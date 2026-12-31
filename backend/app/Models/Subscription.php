<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** One customer's monthly plan. Stripe is the source of truth; App\Services\Subscriptions copies its state here. */
#[Fillable(['plan_id', 'plan_name', 'amount', 'customer_name', 'customer_email', 'company', 'status', 'stripe_session_id', 'stripe_subscription_id', 'stripe_customer_id', 'started_at', 'current_period_end', 'cancel_at', 'ended_at'])]
class Subscription extends Model
{
    /** Set here too, not only in the database: a just-created row goes to Stripe without being re-read. */
    protected $attributes = ['currency' => 'GBP', 'status' => 'pending'];

    /** "pending" and "expired" are ours (Stripe's payment page); the rest are Stripe's own statuses. */
    public const STATUSES = [
        'pending' => 'Awaiting payment', 'expired' => 'Not completed', 'incomplete' => 'Awaiting payment', 'incomplete_expired' => 'Not completed',
        'trialing' => 'Active', 'active' => 'Active', 'past_due' => 'Payment failed', 'unpaid' => 'Payment failed', 'paused' => 'Paused', 'canceled' => 'Ended',
    ];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'started_at' => 'datetime', 'current_period_end' => 'datetime', 'cancel_at' => 'datetime', 'ended_at' => 'datetime'];
    }

    /**
     * Every plan that started, newest first. Both addresses are ASCII, so MySQL's accent-blind comparison can't mix people up.
     *
     * @return Collection<int, self>
     */
    public static function ofCustomer(string $email): Collection
    {
        return static::where('customer_email', Str::lower($email))->whereNotNull('started_at')->latest('id')->get();
    }

    public function canCancel(): bool
    {
        return $this->status !== 'canceled' && ! $this->cancel_at;
    }

    protected static function booted(): void
    {
        static::creating(function (Subscription $s) {
            $s->reference ??= 'LTS-'.now()->format('ymd').'-'.Str::upper(Str::random(5));
        });
    }
}
