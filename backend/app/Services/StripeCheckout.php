<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Subscription;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Stripe\Event;
use Stripe\Exception\ApiErrorException;
use Stripe\Exception\InvalidRequestException;
use Stripe\StripeClient;
use Stripe\Webhook;

/** The only place that talks to Stripe, so tests can swap it out. */
class StripeCheckout
{
    public function enabled(): bool
    {
        return filled(config('services.stripe.secret')) && filled(config('services.stripe.webhook_secret'));
    }

    /**
     * Hosted Stripe Checkout for one order. Payment methods are not listed here on purpose: Checkout shows whatever
     * is switched on in the Stripe Dashboard (cards, Apple/Google Pay, Klarna) that suits the amount and customer.
     *
     * @return array{id: string, url: string}
     */
    public function createSession(Order $order): array
    {
        $site = config('app.site_url');
        $stripe = $this->client();
        // A one-off coupon for exactly this order's discount, so the Stripe receipt shows "Discount (CODE) −£x".
        $discounts = $order->discount_amount > 0 ? [['coupon' => $stripe->coupons->create([
            'amount_off' => (int) round($order->discount_amount * 100),
            'currency' => strtolower($order->currency),
            'duration' => 'once',
            'max_redemptions' => 1,
            'name' => Str::limit("Discount ({$order->discount_code})", 40, ''),
        ], ['idempotency_key' => 'coupon-'.$order->reference])->id]] : [];
        $session = $stripe->checkout->sessions->create([
            'mode' => 'payment',
            'customer_email' => $order->customer_email,
            'client_reference_id' => $order->reference,
            'metadata' => ['order_id' => $order->id, 'reference' => $order->reference],
            'payment_intent_data' => ['metadata' => ['order_id' => $order->id, 'reference' => $order->reference]],
            'line_items' => $order->items->map(fn ($item) => [
                'quantity' => $item->quantity,
                'price_data' => [
                    'currency' => strtolower($order->currency),
                    // Stripe takes the smallest currency unit (pence); amount is the line total.
                    'unit_amount' => (int) round($item->amount * 100 / $item->quantity),
                    'product_data' => ['name' => $item->name],
                ],
            ])->all(),
            'discounts' => $discounts,
            'success_url' => $site.'/checkout/success?session_id={CHECKOUT_SESSION_ID}',
            'cancel_url' => $order->source === 'manual' ? $order->trackingUrl() : $site.'/checkout/cancelled',
            // A manual order can need a second page after the first one expired; two clicks at once still get the same one.
        ], ['idempotency_key' => 'order-'.$order->reference.($order->stripe_session_id ? '-'.$order->stripe_session_id : '')]);

        return ['id' => $session->id, 'url' => $session->url];
    }

    /**
     * The payment page made earlier for an order. "processing" means money is on its way or already taken;
     * "closed" means it expired or the payment failed, so a new page is safe.
     *
     * @return array{state: 'open'|'processing'|'closed', url: ?string}
     */
    public function session(string $id): array
    {
        $session = $this->client()->checkout->sessions->retrieve($id, ['expand' => ['payment_intent']]);

        return ['url' => $session->url, 'state' => match (true) {
            $session->status === 'open' => 'open',
            $session->status === 'complete' && ! in_array($session->payment_intent?->status, ['requires_payment_method', 'canceled'], true) => 'processing',
            default => 'closed',
        }];
    }

    /** Stripe is stricter about email addresses than our validation ("name@gmail"): show that on the email field. */
    public static function rejectBadEmail(ApiErrorException $e): void
    {
        if ($e instanceof InvalidRequestException && $e->getStripeParam() === 'customer_email') {
            throw ValidationException::withMessages(['email' => 'Please check your email address. It does not look complete.']);
        }
    }

    /** Closes an open payment page, so nobody can pay on it any more. Stripe refuses if it was paid a moment ago. */
    public function expireSession(string $id): void
    {
        $this->client()->checkout->sessions->expire($id);
    }

    /**
     * Hosted Stripe Checkout for one monthly plan. Stripe takes the payments, retries failed ones and makes the invoices.
     *
     * @return array{id: string, url: string}
     */
    public function createSubscriptionSession(Subscription $subscription): array
    {
        $site = config('app.site_url');
        $metadata = ['subscription_id' => $subscription->id, 'reference' => $subscription->reference];
        $session = $this->client()->checkout->sessions->create([
            'mode' => 'subscription',
            'customer_email' => $subscription->customer_email,
            'client_reference_id' => $subscription->reference,
            'metadata' => $metadata,
            'subscription_data' => ['metadata' => $metadata],
            // shortcut: each subscriber gets their own product in Stripe; keep one product per plan there if Stripe's reports by plan are needed.
            'line_items' => [[
                'quantity' => 1,
                'price_data' => [
                    'currency' => strtolower($subscription->currency),
                    'unit_amount' => (int) round($subscription->amount * 100),
                    'recurring' => ['interval' => 'month'],
                    'product_data' => ['name' => $subscription->plan_name],
                ],
            ]],
            'success_url' => $site.'/account?plan=started',
            'cancel_url' => $site.'/subscribe/'.$subscription->plan_id,
        ], ['idempotency_key' => 'subscription-'.$subscription->reference]);

        return ['id' => $session->id, 'url' => $session->url];
    }

    /** A subscription's current state, as columns of our subscriptions table. */
    public function subscription(string $id): array
    {
        $s = $this->client()->subscriptions->retrieve($id);
        $date = fn (?int $time) => $time ? Carbon::createFromTimestamp($time) : null;
        $periodEnd = $s->items->data[0]->current_period_end;

        return [
            'status' => $s->status,
            'stripe_customer_id' => $s->customer,
            'current_period_end' => $date($periodEnd),
            // Stripe reports "cancel at the end of the month" either as a date or as a flag.
            'cancel_at' => $date($s->cancel_at ?? ($s->cancel_at_period_end ? $periodEnd : null)),
            'ended_at' => $date($s->ended_at),
        ];
    }

    /** A short-lived link to Stripe's own page for this subscription's card, invoices and cancellation. */
    public function portalUrl(Subscription $subscription, bool $cancel): string
    {
        $stripe = $this->client();
        $site = config('app.site_url');
        // Set up from here, so nobody has to do it by hand in the Stripe Dashboard. Test and live keys each have their own.
        $configuration = Cache::remember('stripe-portal-'.hash('sha256', $site.config('services.stripe.secret')), now()->addMonth(), fn () => $stripe->billingPortal->configurations->create([
            'business_profile' => ['privacy_policy_url' => $site.'/privacy', 'terms_of_service_url' => $site.'/terms'],
            'features' => [
                'invoice_history' => ['enabled' => true],
                'payment_method_update' => ['enabled' => true],
                'subscription_cancel' => ['enabled' => true, 'mode' => 'at_period_end'],
            ],
        ])->id);

        return $stripe->billingPortal->sessions->create([
            'customer' => $subscription->stripe_customer_id,
            'configuration' => $configuration,
            'return_url' => $site.'/account?plan=changed',
            ...($cancel ? ['flow_data' => [
                'type' => 'subscription_cancel',
                'subscription_cancel' => ['subscription' => $subscription->stripe_subscription_id],
                'after_completion' => ['type' => 'redirect', 'redirect' => ['return_url' => $site.'/account?plan=changed']],
            ]] : []),
        ])->url;
    }

    private function client(): StripeClient
    {
        return new StripeClient(config('services.stripe.secret'));
    }

    /** Throws \Stripe\Exception\SignatureVerificationException or \UnexpectedValueException when the request isn't from Stripe. */
    public function verifyWebhook(string $payload, string $signature): Event
    {
        return Webhook::constructEvent($payload, $signature, config('services.stripe.webhook_secret'));
    }
}
