<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OrderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(array_keys(Order::STATUSES))],
            'per_page' => ['sometimes', 'integer', Rule::in([5, 10, 25, 50])],
        ]);

        return response()->json(
            Order::with('items')->when($request->status, fn ($q, $status) => $q->where('status', $status))->latest()->orderByDesc('id')->paginate((int) ($filters['per_page'] ?? 25)),
        );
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
        return response()->json(['data' => $this->save($request)], 201);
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
                    $item = $saved->only('item_type', 'item_id', 'name', 'amount');
                } else {
                    $product = Order::ITEMS[$type]::active()->find($input['id']);
                    if (! $product) {
                        throw ValidationException::withMessages(["items.{$index}" => 'This pricing item is unavailable.']);
                    }
                    $item = ['item_type' => $type, 'item_id' => $product->id, 'name' => $product->name, 'amount' => $product->min_price];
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
