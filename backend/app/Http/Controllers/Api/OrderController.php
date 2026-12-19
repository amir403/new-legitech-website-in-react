<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderFile;
use App\Models\OrderUpdate;
use App\Notifications\OrderLinks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/** The customer's order page. No account: the private key in the emailed link is the proof. */
class OrderController extends Controller
{
    /** Customers may send up to this many brief files (a sketch, an old logo, ideas). */
    public const MAX_BRIEF_FILES = 5;

    public function show(Request $request, string $reference): JsonResponse
    {
        $order = $this->order($request, $reference)->load(['items', 'updates', 'files']);

        return response()->json(['data' => [
            'reference' => $order->reference,
            'customer_name' => $order->customer_name,
            'status' => $order->status,
            'stage' => $order->stage,
            'stages' => Order::STAGES,
            'due_date' => $order->due_date?->toDateString(),
            'amount' => (float) $order->amount,
            'discount_code' => $order->discount_code,
            'discount_amount' => (float) $order->discount_amount,
            'created_at' => $order->created_at,
            'paid_at' => $order->paid_at,
            'delivery_method' => $order->delivery_method,
            'delivered_at' => $order->delivered_at,
            // The team's files appear once they press Deliver, not while they are still uploading.
            'files' => $order->files->filter(fn (OrderFile $f) => $f->kind === 'brief' || $order->delivered_at)
                ->map(fn (OrderFile $f) => $f->only('id', 'kind', 'original_name', 'size', 'is_image', 'created_at'))->values(),
            'can_upload' => $this->canUpload($order),
            'items' => $order->items->map(fn ($i) => ['name' => $i->name, 'type' => $i->item_type, 'quantity' => $i->quantity, 'amount' => (float) $i->amount, 'details' => $i->details]),
            'updates' => $order->updates->map(fn (OrderUpdate $u) => ['stage' => $u->stage, 'body' => $u->body, 'created_at' => $u->created_at]),
        ]]);
    }

    /** The customer's sketch, old logo or ideas, after payment (so strangers can't upload without paying). */
    public function upload(Request $request, string $reference): JsonResponse
    {
        $order = $this->order($request, $reference);
        abort_unless($this->canUpload($order), 409, 'Files can be added to paid shop orders, up to '.self::MAX_BRIEF_FILES.' files.');
        $request->validate(['file' => ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,webp,gif,pdf']], ['file.max' => 'Files can be up to 10 MB.']);

        $file = OrderFile::store($order, $request->file('file'), 'brief');

        return response()->json(['data' => $file->only('id', 'kind', 'original_name', 'size', 'is_image', 'created_at')], 201);
    }

    public function file(Request $request, string $reference, int $file): StreamedResponse
    {
        $order = $this->order($request, $reference);
        $file = $order->files()->findOrFail($file);
        abort_if($file->kind === 'delivery' && ! $order->delivered_at, 404);

        return $file->respond($request->boolean('download'));
    }

    private function order(Request $request, string $reference): Order
    {
        $order = Order::where('reference', $reference)->first();
        // Same answer for a wrong reference and a wrong key, so neither can be guessed one at a time.
        abort_unless($order && hash_equals($order->access_key, (string) $request->query('key')), 404);

        return $order;
    }

    private function canUpload(Order $order): bool
    {
        return $order->status === 'paid' && $order->delivery_method !== null && $order->files()->where('kind', 'brief')->count() < self::MAX_BRIEF_FILES;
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
