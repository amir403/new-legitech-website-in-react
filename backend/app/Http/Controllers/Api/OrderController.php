<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderFile;
use App\Models\OrderUpdate;
use App\Notifications\OrderLinks;
use App\Services\StripeCheckout;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Stripe\Exception\ApiErrorException;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/** The customer's order page. No account: the private key in the emailed link is the proof. */
class OrderController extends Controller
{
    /** Customers may send up to this many brief files (a sketch, an old logo, ideas). */
    public const MAX_BRIEF_FILES = 5;

    private const FILE_FIELDS = ['id', 'kind', 'original_name', 'note', 'size', 'is_image', 'created_at'];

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
            'files' => $order->files->filter(fn (OrderFile $f) => $f->visibleToCustomer($order))
                ->map(fn (OrderFile $f) => $f->only(self::FILE_FIELDS))->values(),
            'can_upload' => $this->canUpload($order),
            'can_pay' => $order->canPay(),
            'items' => $order->items->map(fn ($i) => ['name' => $i->name, 'type' => $i->item_type, 'quantity' => $i->quantity, 'amount' => (float) $i->amount, 'details' => $i->details]),
            'updates' => $order->updates->map(fn (OrderUpdate $u) => ['stage' => $u->stage, 'body' => $u->body, 'created_at' => $u->created_at]),
        ]]);
    }

    /** Starts (or returns to) the Stripe payment of an order the team added. The webhook marks it paid. */
    public function pay(Request $request, StripeCheckout $stripe, string $reference): JsonResponse
    {
        $id = $this->order($request, $reference)->id;

        try {
            // Locked, so the team can't change the order between reading its price and making the payment page.
            $url = DB::transaction(function () use ($stripe, $id) {
                $order = Order::lockForUpdate()->findOrFail($id);
                abort_unless($order->canPay(), 409, 'This order can no longer be paid here. Please reload the page.');
                $earlier = $order->stripe_session_id ? $stripe->session($order->stripe_session_id) : null;
                abort_if($earlier && $earlier['state'] === 'processing', 409, 'Your payment is being processed. This page will show it as paid soon.');
                // One open payment page per order, so it can't be paid twice.
                if ($earlier && $earlier['state'] === 'open') {
                    return $earlier['url'];
                }
                $session = $stripe->createSession($order);
                $order->update(['stripe_session_id' => $session['id']]);

                return $session['url'];
            });
        } catch (ApiErrorException $e) {
            report($e);

            return response()->json(['message' => 'We could not start the payment. Please try again in a moment.'], 502);
        }

        return response()->json(['url' => $url]);
    }

    /** The customer's sketch, old logo or ideas, after payment (so strangers can't upload without paying). */
    public function upload(Request $request, string $reference): JsonResponse
    {
        $order = $this->order($request, $reference);
        abort_unless($this->canUpload($order), 409, 'Files can be added until the order is delivered, up to '.self::MAX_BRIEF_FILES.' files.');
        // Browsers send line breaks in uploads as two characters, which would count against the note's limit.
        $request->merge(['note' => str_replace("\r\n", "\n", $request->input('note') ?? '') ?: null]);
        $request->validate(['file' => ['required', 'file', 'max:25600', 'mimes:jpg,jpeg,png,webp,gif,pdf'], 'note' => ['nullable', 'string', 'max:500']], ['file.max' => 'Files can be up to 25 MB.', 'file.mimes' => 'Only images (JPG, PNG, WebP, GIF) and PDF files can be added.']);

        $file = OrderFile::store($order, $request->file('file'), 'brief', $request->input('note'));

        return response()->json(['data' => $file->only(self::FILE_FIELDS)], 201);
    }

    public function file(Request $request, string $reference, int $file): StreamedResponse
    {
        $order = $this->order($request, $reference);
        $file = $order->files()->findOrFail($file);
        abort_unless($file->visibleToCustomer($order), 404);

        return $file->respond($request->boolean('download'));
    }

    /** Customers can take back their own uploads until the finished files are delivered. */
    public function deleteFile(Request $request, string $reference, int $file): JsonResponse
    {
        $order = $this->order($request, $reference);
        $file = $order->files()->where('kind', 'brief')->findOrFail($file);
        abort_if($order->delivered_at, 409, 'This order has been delivered, so its files can no longer be removed.');
        $file->delete();

        return response()->json(null, 204);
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
        return $order->status === 'paid' && $order->delivery_method !== null && $order->delivered_at === null && $order->files()->where('kind', 'brief')->count() < self::MAX_BRIEF_FILES;
    }

    /** "Lost your link?": emails the customer their order links. The answer is the same whether or not orders exist. */
    public function resend(Request $request): JsonResponse
    {
        $email = $request->validate(['email' => ['required', 'email', 'max:254']])['email'];
        $orders = Order::ofCustomer($email)->take(10);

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
