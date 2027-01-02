<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use App\Models\Subscription;
use App\Services\StripeCheckout;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ApiErrorException;

/** Buying a monthly plan. As with orders, the price comes from the database and only Stripe's webhook starts the plan. */
class SubscriptionController extends Controller
{
    public function store(Request $request, StripeCheckout $stripe): JsonResponse
    {
        $data = $request->validate([
            'plan_id' => ['required', 'integer'],
            'name' => ['required', 'string', 'max:120'],
            // ascii: the account is found by this address, see AccountController::code().
            'email' => ['required', 'email', 'ascii', 'max:254'],
            'company' => ['nullable', 'string', 'max:160'],
            'accept_terms' => ['accepted'],
            // Honeypot: hidden in the form, so only bots fill it in.
            'website' => ['prohibited'],
        ]);

        if (! $stripe->enabled()) {
            return response()->json(['message' => 'Online payment is not available yet. Please get in touch and we will set up your plan.'], 503);
        }

        $plan = Plan::active()->find($data['plan_id'])
            ?? throw ValidationException::withMessages(['plan_id' => 'This plan is no longer available. Please choose another one.']);

        $subscription = Subscription::create([
            'plan_id' => $plan->id, 'plan_name' => $plan->name, 'amount' => $plan->monthly_price,
            'customer_name' => $data['name'], 'customer_email' => Str::lower($data['email']), 'company' => $data['company'] ?? null,
        ]);

        try {
            $session = $stripe->createSubscriptionSession($subscription);
        } catch (ApiErrorException $e) {
            $subscription->update(['status' => 'expired']);
            StripeCheckout::rejectBadEmail($e);
            report($e);

            return response()->json(['message' => 'We could not start the payment. Please try again in a moment.'], 502);
        }
        $subscription->update(['stripe_session_id' => $session['id']]);

        return response()->json(['url' => $session['url']], 201);
    }
}
