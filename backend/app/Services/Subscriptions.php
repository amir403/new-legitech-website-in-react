<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Setting;
use App\Models\Subscription;
use App\Notifications\SubscriptionChanged;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Throwable;

/** Copies a subscription's state from Stripe and emails both sides when something important changed. */
class Subscriptions
{
    public function __construct(private StripeCheckout $stripe) {}

    /**
     * Webhooks can arrive late, twice or out of order, so the event is only a signal: the current state is read from Stripe
     * while the row is locked. Renewals and failed payments change the status or period end, so they arrive here too.
     */
    public function sync(Subscription $subscription, string $stripeId): void
    {
        [$sub, $change] = DB::transaction(function () use ($subscription, $stripeId) {
            $sub = Subscription::lockForUpdate()->findOrFail($subscription->id);
            $sub->fill([...$this->stripe->subscription($stripeId), 'stripe_subscription_id' => $stripeId]);
            $change = $this->change($sub);
            if ($change === 'started') {
                $sub->started_at = now();
                // The account they sign in to with an emailed code.
                Customer::firstOrCreate(['email' => $sub->customer_email], $sub->only('company') + ['name' => $sub->customer_name]);
            }
            $sub->save();

            return [$sub, $change];
        });

        if ($change) {
            try {
                Notification::route('mail', Setting::enquiryEmail())->notify(new SubscriptionChanged($sub, $change, forCustomer: false));
                Notification::route('mail', [$sub->customer_email => $sub->customer_name])->notify(new SubscriptionChanged($sub, $change, forCustomer: true));
            } catch (Throwable $e) {
                report($e); // saved, and shown in the account and the admin either way
            }
        }
    }

    private function change(Subscription $sub): ?string
    {
        $failing = ['past_due', 'unpaid'];

        return match (true) {
            ! $sub->started_at => in_array($sub->status, ['active', 'trialing'], true) ? 'started' : null,
            $sub->status === 'canceled' => $sub->getOriginal('status') === 'canceled' ? null : 'ended',
            in_array($sub->status, $failing, true) && ! in_array($sub->getOriginal('status'), $failing, true) => 'payment_failed',
            $sub->cancel_at && ! $sub->getOriginal('cancel_at') => 'cancelling',
            ! $sub->cancel_at && $sub->getOriginal('cancel_at') => 'resumed',
            default => null,
        };
    }
}
