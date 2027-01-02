<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DiscountCode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Setting;
use App\Models\Subscription;
use App\Notifications\OrderPaid;
use App\Services\StripeCheckout;
use App\Services\Subscriptions;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ApiErrorException;
use Stripe\Exception\SignatureVerificationException;
use UnexpectedValueException;

/**
 * Online payment through Stripe Checkout. The amount always comes from the database (the item's "from" price),
 * never from the browser, and an order only becomes paid when Stripe's signed webhook says so.
 */
class CheckoutController extends Controller
{
    public function __construct(private StripeCheckout $stripe) {}

    /** The cart: each item once. Only shop products have an option, a quantity and brief answers. */
    private const ITEM_RULES = [
        'items' => ['required', 'array', 'min:1', 'max:20'],
        'items.*' => ['required', 'array:type,id,option_id,quantity,answers'],
        'items.*.type' => ['required', 'in:package,bundle,addon,product'],
        'items.*.id' => ['required', 'integer'],
        'items.*.option_id' => ['required_if:items.*.type,product', 'prohibited_unless:items.*.type,product', 'nullable', 'integer'],
        'items.*.quantity' => ['prohibited_unless:items.*.type,product', 'nullable', 'integer', 'min:1', 'max:10'],
        // One answer per brief question, in the product's order; checked against the questions in productLine().
        'items.*.answers' => ['prohibited_unless:items.*.type,product', 'nullable', 'array', 'max:20'],
        'items.*.answers.*' => ['nullable', 'string', 'max:2000'],
        'discount_code' => ['nullable', 'string', 'max:40'],
    ];

    /** "Apply" at checkout: the discount a code gives the current cart, for display only; store() checks it again. */
    public function discount(Request $request): JsonResponse
    {
        $data = $request->validate([...self::ITEM_RULES, 'discount_code' => ['required', 'string', 'max:40']]);
        [$lines, $shop] = $this->lines($data['items'], brief: false);
        $subtotal = (float) $lines->sum('amount');
        [$code, $discount] = DiscountCode::discountFor($data['discount_code'], $subtotal, $shop);

        return response()->json(['data' => ['code' => $code, 'discount' => $discount, 'total' => round($subtotal - $discount, 2)]]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            ...self::ITEM_RULES,
            'delivery_method' => ['nullable', Rule::in(['email', 'link'])],
            'name' => ['required', 'string', 'max:120'],
            // ascii: the account is found by this address, see AccountController::code().
            'email' => ['required', 'email', 'ascii', 'max:254'],
            'company' => ['nullable', 'string', 'max:160'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'accept_terms' => ['accepted'],
            // Honeypot: hidden in the form, so only bots fill it in.
            'website' => ['prohibited'],
        ]);

        if (! $this->stripe->enabled()) {
            return response()->json(['message' => 'Online payment is not available yet. Please get in touch and we will send you a payment link.'], 503);
        }

        [$lines, $shop] = $this->lines($data['items'], brief: true);
        if ($shop && empty($data['delivery_method'])) {
            throw ValidationException::withMessages(['delivery_method' => 'Please choose how you would like to receive your files.']);
        }
        $subtotal = (float) $lines->sum('amount');
        [$code, $discount] = filled($data['discount_code'] ?? null) ? DiscountCode::discountFor($data['discount_code'], $subtotal, $shop) : [null, 0];

        $order = DB::transaction(function () use ($data, $lines, $shop, $subtotal, $code, $discount) {
            $order = Order::create([
                'item_name' => Str::limit($lines->pluck('name')->join(', '), 250),
                // What the customer pays: the lines minus the discount (Stripe gets the discount as a coupon).
                'amount' => round($subtotal - $discount, 2),
                'discount_code' => $code,
                'discount_amount' => $discount,
                'customer_name' => $data['name'],
                'customer_email' => $data['email'],
                'company' => $data['company'] ?? null,
                'notes' => $data['notes'] ?? null,
                'delivery_method' => $shop ? $data['delivery_method'] : null,
            ]);
            $order->items()->createMany($lines);

            return $order;
        });

        try {
            $session = $this->stripe->createSession($order);
        } catch (ApiErrorException $e) {
            $order->update(['status' => 'failed']);
            StripeCheckout::rejectBadEmail($e);
            report($e);

            return response()->json(['message' => 'We could not start the payment. Please try again in a moment.'], 502);
        }

        $order->update(['stripe_session_id' => $session['id']]);

        return response()->json(['url' => $session['url']], 201);
    }

    /**
     * The order lines with prices from the DB, and whether they are shop products.
     *
     * @return array{0: Collection, 1: bool}
     */
    private function lines(array $items, bool $brief): array
    {
        $gone = ValidationException::withMessages(['items' => 'Something in your cart is no longer available. Please remove it and try again.']);
        $input = collect($items)->unique(fn ($i) => $i['type'].'-'.$i['id']);
        $products = $input->where('type', 'product');
        if ($products->isEmpty()) {
            return [$this->pricingLines($input) ?? throw $gone, false];
        }
        // Shop orders are made from a brief and delivered as files, so they never share an order with a project.
        if ($products->count() < $input->count()) {
            throw ValidationException::withMessages(['items' => 'Shop items and packages need separate orders. Please remove one or the other.']);
        }

        return [$products->map(fn ($i, $index) => $this->productLine($i, $index, $brief) ?? throw $gone)->values(), true];
    }

    /**
     * A shop line: the option's price from the DB × quantity, with the option and the brief answers kept in details.
     * Null when the product or option is gone. Throws when a required brief answer is missing.
     */
    private function productLine(array $input, int $index, bool $brief = true): ?array
    {
        $product = Product::active()->with('options')->find($input['id']);
        $option = $product?->options->firstWhere('id', $input['option_id']);
        if (! $option) {
            return null;
        }
        $quantity = $input['quantity'] ?? 1;
        $answers = [];
        foreach ($product->brief_fields as $j => $field) {
            if ($field['kind'] === 'upload_note') {
                continue;
            }
            $answer = trim((string) ($input['answers'][$j] ?? ''));
            if ($brief && $answer === '' && $field['required']) {
                throw ValidationException::withMessages(["items.{$index}.answers.{$j}" => "Please fill in “{$field['label']}” for your {$product->name}."]);
            }
            $answers[] = ['label' => $field['label'], 'answer' => $answer];
        }

        return [
            'item_type' => 'product', 'item_id' => $product->id, 'quantity' => $quantity,
            'name' => "{$product->name} ({$option->name})",
            'amount' => number_format((float) $option->price * $quantity, 2, '.', ''),
            'details' => [
                'description' => $product->summary, 'option' => $option->name, 'option_id' => $option->id,
                'revisions' => $option->revisions, 'delivery_time' => $option->delivery_time, 'unit_price' => (float) $option->price,
                'includes' => $product->includes, 'answers' => $answers,
            ],
        ];
    }

    /** Packages, bundles and add-ons, each at its "from" price. Null when one is gone. */
    private function pricingLines(Collection $input): ?Collection
    {
        $items = $input->map(fn ($i) => ($item = Order::ITEMS[$i['type']]::active()->find($i['id'])) ? [$i['type'], $item] : null);
        if ($items->contains(null)) {
            return null;
        }
        $items = $items->values();

        // An order is one project: it has one stage and one due date.
        if ($items->filter(fn ($i) => $i[0] !== 'addon')->count() > 1) {
            throw ValidationException::withMessages(['items' => 'You can buy one package or bundle per order. For another project, please place a separate order.']);
        }
        if ($items->pluck('1.pricing_category_id')->filter()->unique()->count() > 1) {
            throw ValidationException::withMessages(['items' => 'Everything in one order must be for the same type of project. Please place a separate order for the rest.']);
        }

        return $items->map(fn ($i) => ['item_type' => $i[0], 'item_id' => $i[1]->id, 'name' => $i[0] === 'package' ? "{$i[1]->name} package" : $i[1]->name, 'amount' => $i[1]->min_price, 'details' => OrderItem::detailsFor($i[1])]);
    }

    /** For the success page. The Checkout Session id is unguessable, and only non-personal fields are returned. */
    public function show(string $sessionId): JsonResponse
    {
        $order = Order::where('stripe_session_id', $sessionId)->firstOrFail();

        return response()->json(['data' => [
            'reference' => $order->reference,
            'item_name' => $order->item_name,
            'amount' => (float) $order->amount,
            'status' => $order->status,
            'from_cart' => $order->source !== 'manual',
            // Whoever holds the Checkout Session id is the buyer, so they can go straight to the order page.
            'tracking_url' => $order->status === 'paid' ? $order->trackingUrl() : null,
        ]]);
    }

    public function webhook(Request $request, Subscriptions $subscriptions): JsonResponse
    {
        try {
            $event = $this->stripe->verifyWebhook($request->getContent(), (string) $request->header('Stripe-Signature'));
        } catch (SignatureVerificationException|UnexpectedValueException) {
            return response()->json(['message' => 'Invalid signature.'], 400);
        }

        $object = $event->data->object;

        // Monthly plans: a finished checkout names its subscription, later events are about the subscription itself.
        $plan = match (true) {
            $event->type === 'checkout.session.completed' && ($object->mode ?? null) === 'subscription' => [Subscription::where('stripe_session_id', $object->id)->first(), $object->subscription],
            in_array($event->type, ['customer.subscription.updated', 'customer.subscription.deleted'], true) => [Subscription::where('stripe_subscription_id', $object->id)->first(), $object->id],
            default => null,
        };
        if ($plan) {
            if ($plan[0]) {
                $subscriptions->sync(...$plan);
            }

            return response()->json(['received' => true]);
        }

        match ($event->type) {
            // An order added by the team stays open when a payment fails or runs out of time: the customer can try again.
            // Cards and Klarna are usually paid at completion; slower methods report later via async_payment_*.
            'checkout.session.completed' => $object->payment_status === 'paid' ? $this->markPaid($object) : null,
            'checkout.session.async_payment_succeeded' => $this->markPaid($object),
            'checkout.session.async_payment_failed' => $this->orderFor($object)->where('status', 'pending')->where('source', '!=', 'manual')->update(['status' => 'failed']),
            // One of the two: the session belongs to an order or to a monthly plan.
            'checkout.session.expired' => $this->orderFor($object)->where('status', 'pending')->where('source', '!=', 'manual')->update(['status' => 'expired'])
                ?: Subscription::where('stripe_session_id', $object->id)->where('status', 'pending')->update(['status' => 'expired']),
            // Without a payment intent, where() would match every unpaid order.
            'charge.refunded' => $object->refunded && $object->payment_intent
                ? Order::where('stripe_payment_intent', $object->payment_intent)->update(['status' => 'refunded'])
                : null,
            default => null,
        };

        // Always 200 for a verified event, so Stripe stops retrying ones we don't act on.
        return response()->json(['received' => true]);
    }

    private function orderFor(object $session): Builder
    {
        return Order::where('stripe_session_id', $session->id);
    }

    /** Stripe retries webhooks, so this must be safe to run twice: only a pending order is updated and emailed. */
    private function markPaid(object $session): void
    {
        $order = Order::where('stripe_session_id', $session->id)->where('status', 'pending')->first();
        if (! $order) {
            return;
        }

        if ($order->discount_code) {
            // Counted on payment, so abandoned checkouts don't use a code up. shortcut: two buyers paying at once can go one over max_uses; lock the row if that ever matters.
            DiscountCode::where('code', $order->discount_code)->increment('used_count');
        }
        $order->update([
            'status' => 'paid', 'paid_at' => now(), 'stripe_payment_intent' => $session->payment_intent,
            'due_date' => $order->due_date ?? $order->estimateDueDate(now()),
        ]);

        // The payment is already recorded and visible in /admin, so a mail outage must not fail the webhook.
        // Two separate sends: a problem with the team's mailbox must not cost the customer their email.
        rescue(fn () => Notification::route('mail', Setting::enquiryEmail())->notify(new OrderPaid($order, forCustomer: false)));
        rescue(fn () => Notification::route('mail', [$order->customer_email => $order->customer_name])->notify(new OrderPaid($order, forCustomer: true)));
    }
}
