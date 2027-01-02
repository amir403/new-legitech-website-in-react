<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Setting;
use App\Models\Subscription;
use App\Notifications\AccountCode;
use App\Notifications\CancellationRequested;
use App\Services\StripeCheckout;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ApiErrorException;

/** The customer's account: sign in with an emailed code, see every order, ask to cancel, manage monthly plans. Uses the "customer" guard, never the admin's. */
class AccountController extends Controller
{
    private const CODE_MINUTES = 10;

    /** Null when signed out. Also sets the CSRF cookie the sign-in form needs. */
    public function show(): JsonResponse
    {
        $customer = Auth::guard('customer')->user();

        return response()->json(['data' => $customer ? [
            ...$customer->only('email', 'name', 'company'),
            'orders' => Order::ofCustomer($customer->email)->map(fn (Order $o) => [
                ...$o->only('reference', 'item_name', 'status', 'created_at', 'cancel_requested_at', 'cancel_closed_at'),
                'amount' => (float) $o->amount,
                'stage' => Order::STAGES[$o->stage] ?? $o->stage,
                'step' => (int) array_search($o->stage, array_keys(Order::STAGES), true) + 1,
                'steps' => count(Order::STAGES),
                'due_date' => in_array($o->stage, ['delivered', 'support'], true) ? null : $o->due_date?->toDateString(),
                'tracking_url' => $o->trackingUrl(),
                'can_cancel' => $o->canRequestCancellation(),
                'can_pay' => $o->canPay(),
            ])->values(),
            'subscriptions' => Subscription::ofCustomer($customer->email)->map(fn (Subscription $s) => [
                ...$s->only('reference', 'plan_name', 'status', 'started_at', 'current_period_end', 'cancel_at', 'ended_at'),
                'amount' => (float) $s->amount,
                'status_label' => Subscription::STATUSES[$s->status] ?? $s->status,
                'can_cancel' => $s->canCancel(),
            ]),
        ] : null]);
    }

    /** Step 1: emails a code if the address has orders. The answer is always the same, so it can't reveal who is a customer. */
    public function code(Request $request): JsonResponse
    {
        // ascii: MySQL compares "gmaíl.com" and "gmail.com" as equal, so a lookalike address must not get someone's orders.
        $email = Str::lower($request->validate(['email' => ['required', 'email', 'ascii', 'max:254']])['email']);
        $code = (string) random_int(100000, 999999);
        // At most 5 codes an hour per address. After that the code is never sent and never works, so nobody can keep asking for new ones to guess.
        $allowed = RateLimiter::attempt('account-code:'.$email, 5, fn () => true, 3600);
        // Kept in this browser's session, so a code only works where it was asked for.
        $request->session()->put('account.code', ['id' => Str::random(20), 'email' => $email, 'hash' => Hash::make($allowed ? $code : Str::random(40)), 'until' => now()->addMinutes(self::CODE_MINUTES)->timestamp]);

        // After the response, so how long it takes doesn't reveal a customer either.
        defer(function () use ($email, $code, $allowed) {
            if ($allowed && (Order::ofCustomer($email)->isNotEmpty() || Customer::where('email', $email)->exists())) {
                Notification::route('mail', $email)->notify(new AccountCode($code));
            }
        });

        return response()->json(['message' => 'If you have ordered with that email address, we have sent a 6-digit code to it.']);
    }

    /** Step 2: the code signs them in. The account is created the first time. */
    public function login(Request $request): JsonResponse
    {
        $code = $request->validate(['code' => ['required', 'digits:6']])['code'];
        $pending = $request->session()->get('account.code');
        if (! $pending || $pending['until'] < now()->timestamp || RateLimiter::hit('account-tries:'.$pending['id'], self::CODE_MINUTES * 60) > 5) {
            $request->session()->forget('account.code');
            throw ValidationException::withMessages(['code' => 'This code has expired. Please ask for a new one.']);
        }
        if (! Hash::check($code, $pending['hash'])) {
            throw ValidationException::withMessages(['code' => 'That code is not right. Please check the email and try again.']);
        }

        $order = Order::ofCustomer($pending['email'])->first();
        $customer = Customer::firstOrCreate(['email' => $pending['email']], ['name' => $order?->customer_name ?? $pending['email'], 'company' => $order?->company]);
        $request->session()->forget('account.code');
        Auth::guard('customer')->login($customer);
        $request->session()->regenerate();

        return $this->show();
    }

    public function logout(Request $request): JsonResponse
    {
        // Only the customer is signed out: the same browser may also hold an admin session.
        Auth::guard('customer')->logout();
        $request->session()->regenerate(true);

        return response()->json(null, 204);
    }

    public function profile(Request $request): JsonResponse
    {
        $request->user('customer')->update($request->validate([
            'name' => ['required', 'string', 'max:120'],
            'company' => ['nullable', 'string', 'max:160'],
        ]));

        return $this->show();
    }

    /** Stripe's page for one of their plans: straight to cancelling it, or to the card and invoices. */
    public function portal(Request $request, StripeCheckout $stripe, string $reference): JsonResponse
    {
        $cancel = $request->validate(['cancel' => ['sometimes', 'boolean']])['cancel'] ?? false;
        $subscription = Subscription::ofCustomer($request->user('customer')->email)->firstWhere('reference', $reference) ?? abort(404);
        abort_if($cancel && ! $subscription->canCancel(), 409, 'This plan is already cancelled.');

        try {
            return response()->json(['url' => $stripe->portalUrl($subscription, $cancel)]);
        } catch (ApiErrorException $e) {
            report($e);

            return response()->json(['message' => 'Stripe is not available.'], 502);
        }
    }

    /** A request, not a cancellation: the team decides the refund, as some of the work may be done (see /terms). */
    public function cancel(Request $request, string $reference): JsonResponse
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:2000']]);
        $order = Order::ofCustomer($request->user('customer')->email)->firstWhere('reference', $reference) ?? abort(404);
        abort_unless($order->canRequestCancellation(), 409, 'This order cannot be cancelled here. Please contact us.');

        // The condition is in the query, so a double click sends one request.
        $saved = Order::whereKey($order->id)->whereNull('cancel_requested_at')->update(['cancel_requested_at' => now(), 'cancel_reason' => $data['reason'] ?? null]);
        if ($saved) {
            $order->refresh();
            // Two separate sends: a problem with the team's mailbox must not cost the customer their email.
            rescue(fn () => Notification::route('mail', Setting::enquiryEmail())->notify(new CancellationRequested($order, forCustomer: false)));
            rescue(fn () => Notification::route('mail', [$order->customer_email => $order->customer_name])->notify(new CancellationRequested($order, forCustomer: true)));
        }

        return $this->show();
    }
}
