<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderUpdate;
use App\Notifications\OrderLinks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Throwable;

/** The customer's order page. No account: the private key in the emailed link is the proof. */
class OrderController extends Controller
{
    public function show(Request $request, string $reference): JsonResponse
    {
        $order = Order::with(['items', 'updates'])->where('reference', $reference)->first();
        // Same answer for a wrong reference and a wrong key, so neither can be guessed one at a time.
        abort_unless($order && hash_equals($order->access_key, (string) $request->query('key')), 404);

        return response()->json(['data' => [
            'reference' => $order->reference,
            'customer_name' => $order->customer_name,
            'status' => $order->status,
            'stage' => $order->stage,
            'stages' => Order::STAGES,
            'due_date' => $order->due_date?->toDateString(),
            'amount' => (float) $order->amount,
            'created_at' => $order->created_at,
            'paid_at' => $order->paid_at,
            'items' => $order->items->map(fn ($i) => ['name' => $i->name, 'type' => $i->item_type, 'amount' => (float) $i->amount, 'details' => $i->details]),
            'updates' => $order->updates->map(fn (OrderUpdate $u) => ['stage' => $u->stage, 'body' => $u->body, 'created_at' => $u->created_at]),
        ]]);
    }

    /** "Lost your link?": emails the customer their order links. The answer is the same whether or not orders exist. */
    public function resend(Request $request): JsonResponse
    {
        $email = $request->validate(['email' => ['required', 'email', 'max:254']])['email'];
        $orders = Order::where('customer_email', $email)->whereIn('status', ['paid', 'refunded'])
            ->orWhere(fn ($q) => $q->where('customer_email', $email)->where('source', 'manual'))
            ->latest()->limit(10)->get();

        if ($orders->isNotEmpty()) {
            try {
                Notification::route('mail', $email)->notify(new OrderLinks($orders));
            } catch (Throwable $e) {
                report($e);
            }
        }

        return response()->json(['message' => 'If we have orders for that email address, we have sent the links to it.']);
    }
}
