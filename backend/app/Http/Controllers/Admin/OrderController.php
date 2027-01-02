<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderFile;
use App\Models\OrderItem;
use App\Notifications\OrderAdded;
use App\Notifications\OrderDelivered;
use App\Notifications\OrderPaid;
use App\Notifications\OrderProgress;
use App\Services\StripeCheckout;
use App\Support\Csv;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ApiErrorException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class OrderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $this->filters($request);

        return response()->json(
            $this->query($filters)->with(['items', 'files', 'updates.user:id,name'])->paginate((int) ($filters['per_page'] ?? 25))
                ->through(fn (Order $o) => [...$o->toArray(), 'tracking_url' => $o->trackingUrl()]),
        );
    }

    /** Moves the project on: stage, due date and an optional note, which the customer sees and (by default) is emailed. */
    public function progress(Request $request, Order $order): JsonResponse
    {
        abort_unless($order->status === 'paid' || $order->source === 'manual', 409, 'Only paid orders (or manual ones) have project progress.');
        $data = $request->validate([
            'stage' => ['required', Rule::in(array_keys(Order::STAGES))],
            'due_date' => ['nullable', 'date'],
            'body' => ['nullable', 'string', 'max:3000'],
            'notify' => ['boolean'],
        ]);

        $stageChanged = $data['stage'] !== $order->stage;
        $order->update(['stage' => $data['stage'], 'due_date' => $data['due_date'] ?? null]);
        $update = null;
        if ($stageChanged || filled($data['body'] ?? null)) {
            $update = $order->updates()->create(['user_id' => $request->user()->id, 'stage' => $stageChanged ? $data['stage'] : null, 'body' => $data['body'] ?? null]);
        }

        if ($update && ($data['notify'] ?? true)) {
            try {
                Notification::route('mail', [$order->customer_email => $order->customer_name])->notify(new OrderProgress($order, $update));
            } catch (Throwable $e) {
                report($e); // the update is saved and visible on the order page either way
            }
        }

        return response()->json(['data' => $order->load(['items', 'files', 'updates.user:id,name'])]);
    }

    /** A manual order paid outside Stripe, such as by bank transfer. The customer gets the same confirmation as after an online payment. */
    public function markPaid(Order $order): JsonResponse
    {
        $order = DB::transaction(function () use ($order) {
            $order = Order::with('items')->lockForUpdate()->findOrFail($order->id);
            $this->authorizeManualOrder($order);
            $order->update(['status' => 'paid', 'paid_at' => now(), 'due_date' => $order->due_date ?? $order->estimateDueDate(now())]);

            return $order;
        });
        rescue(fn () => Notification::route('mail', [$order->customer_email => $order->customer_name])->notify(new OrderPaid($order, forCustomer: true)));

        return response()->json(null, 204);
    }

    /** The team has dealt with a cancellation request (the refund itself is made in Stripe). */
    public function closeCancellation(Order $order): JsonResponse
    {
        abort_unless($order->cancel_requested_at && ! $order->cancel_closed_at, 409, 'There is no open cancellation request.');
        $order->forceFill(['cancel_closed_at' => now()])->save();

        return response()->json(null, 204);
    }

    /** The team's files: private until "Deliver", unless they are shown to the customer straight away. */
    public function upload(Request $request, Order $order): JsonResponse
    {
        abort_unless($order->status === 'paid', 409, 'Files can only be added to paid orders.');
        // Browsers send line breaks in uploads as two characters, which would count against the note's limit.
        $request->merge(['note' => str_replace("\r\n", "\n", $request->input('note') ?? '') ?: null]);
        $request->validate(
            ['file' => ['required', 'file', 'max:25600', 'mimes:jpg,jpeg,png,webp,gif,svg,pdf,zip,ai,eps,psd,doc,docx,html,txt'], 'note' => ['nullable', 'string', 'max:500'], 'shared' => ['boolean']],
            ['file.max' => 'Files can be up to 25 MB.'],
        );

        $file = OrderFile::store($order, $request->file('file'), 'delivery', $request->input('note'), $request->user()->id);
        $file->update(['shared' => $request->boolean('shared')]);

        return response()->json(['data' => $file], 201);
    }

    /** Shows (or hides again) one of the team's files before delivery. */
    public function shareFile(Request $request, Order $order, int $file): JsonResponse
    {
        $data = $request->validate(['shared' => ['required', 'boolean']]);
        $file = $order->files()->where('kind', 'delivery')->findOrFail($file);
        $file->update($data);

        return response()->json(['data' => $file]);
    }

    public function file(Request $request, Order $order, int $file): StreamedResponse
    {
        return $order->files()->findOrFail($file)->respond($request->boolean('download'));
    }

    /** Only the team's own files can be removed here; the customer's uploads stay with the order. */
    public function deleteFile(Order $order, int $file): JsonResponse
    {
        $order->files()->where('kind', 'delivery')->findOrFail($file)->delete();

        return response()->json(null, 204);
    }

    /** Shows the team's files to the customer, moves the order to "Delivered" and emails them (attachments or a link). */
    public function deliver(Request $request, Order $order): JsonResponse
    {
        abort_unless($order->status === 'paid', 409, 'Only paid orders can be delivered.');
        abort_unless($order->files()->where('kind', 'delivery')->exists(), 422, 'Upload the finished files first.');

        $stageChanged = $order->stage !== 'delivered';
        $order->update(['delivered_at' => now(), 'stage' => 'delivered']);
        $order->updates()->create(['user_id' => $request->user()->id, 'stage' => $stageChanged ? 'delivered' : null, 'body' => 'Your finished files are ready on this page.']);

        try {
            Notification::route('mail', [$order->customer_email => $order->customer_name])->notify(new OrderDelivered($order->load('files')));
        } catch (Throwable $e) {
            report($e); // the files are on the order page either way
        }

        return response()->json(['data' => $order->load(['items', 'files', 'updates.user:id,name'])]);
    }

    /** For the accountant: one row per order, amounts in GBP. */
    public function export(Request $request): StreamedResponse
    {
        $rows = $this->query($this->filters($request))->with('items')->lazy()->map(fn (Order $o) => [
            $o->reference, $o->created_at->format('Y-m-d H:i'), $o->paid_at?->format('Y-m-d H:i'), Order::STATUSES[$o->status] ?? $o->status,
            $o->source, $o->customer_name, $o->customer_email, $o->company, $o->items->pluck('name')->join('; '), $o->amount, $o->currency, $o->stripe_payment_intent,
        ]);

        return Csv::download('orders-'.now()->format('Y-m-d').'.csv', ['Reference', 'Created', 'Paid', 'Status', 'Source', 'Customer', 'Email', 'Company', 'Items', 'Amount', 'Currency', 'Stripe payment'], $rows);
    }

    private function filters(Request $request): array
    {
        return $request->validate([
            'status' => ['nullable', Rule::in(array_keys(Order::STATUSES))],
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', Rule::in([5, 10, 25, 50])],
        ]);
    }

    private function query(array $filters)
    {
        return Order::query()
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['q'] ?? null, fn ($q, $term) => $q->where(fn ($q) => $q
                ->where('reference', 'like', "%{$term}%")->orWhere('customer_name', 'like', "%{$term}%")
                ->orWhere('customer_email', 'like', "%{$term}%")->orWhere('company', 'like', "%{$term}%")))
            ->when($filters['from'] ?? null, fn ($q, $from) => $q->whereDate('created_at', '>=', $from))
            ->when($filters['to'] ?? null, fn ($q, $to) => $q->whereDate('created_at', '<=', $to))
            ->latest()->orderByDesc('id');
    }

    public function options(): array
    {
        $options = [];
        foreach (Order::ITEMS as $type => $model) {
            foreach ($model::active()->orderBy('name')->get(['id', 'name', 'min_price']) as $item) {
                $options[] = ['type' => $type, ...$item->only('id', 'name', 'min_price')];
            }
        }

        return ['data' => $options];
    }

    public function store(Request $request): JsonResponse
    {
        $request->validate(['notify' => ['boolean']]);
        $order = $this->save($request);
        if ($request->boolean('notify', true)) {
            // The order is saved either way; the team can also copy its link for the customer.
            rescue(fn () => Notification::route('mail', [$order->customer_email => $order->customer_name])->notify(new OrderAdded($order)));
        }

        return response()->json(['data' => $order], 201);
    }

    public function update(Request $request, Order $order): JsonResponse
    {
        return response()->json(['data' => $this->save($request, $order)]);
    }

    public function destroy(Order $order): JsonResponse
    {
        DB::transaction(function () use ($order) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            $this->authorizeManualOrder($order);
            $order->delete();
        });

        return response()->json(null, 204);
    }

    private function authorizeManualOrder(Order $order): void
    {
        abort_unless($order->source === 'manual' && $order->status === 'pending', 409, 'Only unpaid manual orders can be changed here.');
        if (! $order->stripe_session_id) {
            return;
        }
        // The customer may have a payment page open: close it, or they could pay the old price, or for a deleted order.
        try {
            $stripe = app(StripeCheckout::class);
            $state = $stripe->session($order->stripe_session_id)['state'];
            abort_if($state === 'processing', 409, 'The customer is paying for this order right now, so it cannot be changed.');
            if ($state === 'open') {
                $stripe->expireSession($order->stripe_session_id);
            }
        } catch (ApiErrorException $e) {
            report($e);
            abort(502, 'Could not close the customer\'s payment page at Stripe. Please try again in a moment.');
        }
    }

    private function save(Request $request, ?Order $order = null): Order
    {
        $data = $request->validate([
            'customer_name' => ['required', 'string', 'max:255'],
            'customer_email' => ['required', 'email', 'max:255'],
            'company' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'items' => ['required', 'array', 'min:1', 'max:30'],
            'items.*' => ['required', 'array:type,id'],
            'items.*.type' => ['required', Rule::in(array_keys(Order::ITEMS))],
            'items.*.id' => ['required', 'integer', 'min:1'],
        ]);

        return DB::transaction(function () use ($order, $data) {
            $order = $order ? Order::with('items')->lockForUpdate()->findOrFail($order->id) : new Order;
            if ($order->exists) {
                $this->authorizeManualOrder($order);
            }

            $previous = $order->exists ? $order->items->keyBy(fn ($item) => $item->item_type.':'.$item->item_id) : collect();
            $items = [];
            $cents = 0;
            foreach ($data['items'] as $index => $input) {
                $type = $input['type'];
                $key = $type.':'.$input['id'];
                if (isset($items[$key])) {
                    throw ValidationException::withMessages(["items.{$index}" => 'Each pricing item can be included once.']);
                }
                if ($saved = $previous->get($key)) {
                    $item = $saved->only('item_type', 'item_id', 'name', 'amount', 'details');
                } else {
                    $product = Order::ITEMS[$type]::active()->find($input['id']);
                    if (! $product) {
                        throw ValidationException::withMessages(["items.{$index}" => 'This pricing item is unavailable.']);
                    }
                    $item = ['item_type' => $type, 'item_id' => $product->id, 'name' => $product->name, 'amount' => $product->min_price, 'details' => OrderItem::detailsFor($product)];
                }
                $cents += (int) str_replace('.', '', $item['amount']);
                $items[$key] = $item;
            }
            if ($cents > 9999999999) {
                throw ValidationException::withMessages(['items' => 'The order total is too large.']);
            }

            $order->fill(collect($data)->except('items')->all());
            $order->forceFill([
                'source' => 'manual', 'status' => 'pending', 'currency' => 'GBP',
                'item_name' => Str::limit(implode(', ', array_column($items, 'name')), 255, ''),
                'amount' => number_format($cents / 100, 2, '.', ''),
            ])->save();
            $order->items()->delete();
            $order->items()->createMany(array_values($items));

            return $order->load('items');
        });
    }
}
