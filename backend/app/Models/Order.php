<?php

namespace App\Models;

use App\Services\StripeCheckout;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable(['item_name', 'amount', 'currency', 'customer_name', 'customer_email', 'company', 'notes', 'delivery_method', 'discount_code', 'discount_amount', 'status', 'stripe_session_id', 'stripe_payment_intent', 'paid_at', 'delivered_at', 'stage', 'due_date'])]
#[Hidden(['access_key'])]
class Order extends Model
{
    /** Set here too, not only in the database: a just-created order goes to Stripe without being re-read. */
    protected $attributes = ['currency' => 'GBP'];

    /** Payment status. */
    public const STATUSES = ['pending' => 'Awaiting payment', 'paid' => 'Paid', 'failed' => 'Failed', 'expired' => 'Expired', 'refunded' => 'Refunded'];

    /** Where the work is, shown to the customer as a timeline in this order. */
    public const STAGES = [
        'received' => 'Order received', 'kickoff' => 'Kickoff', 'design' => 'Design', 'build' => 'Build',
        'review' => 'Your review', 'delivered' => 'Delivered', 'support' => 'Aftercare and support',
    ];

    /** What can be bought online: item_type => model. The price charged is the item's "from" price (min_price). */
    public const ITEMS = ['package' => Package::class, 'bundle' => Bundle::class, 'addon' => Addon::class];

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function files(): HasMany
    {
        return $this->hasMany(OrderFile::class)->orderBy('id');
    }

    public function updates(): HasMany
    {
        return $this->hasMany(OrderUpdate::class)->latest('id');
    }

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'discount_amount' => 'decimal:2', 'paid_at' => 'datetime', 'delivered_at' => 'datetime', 'cancel_requested_at' => 'datetime', 'cancel_closed_at' => 'datetime', 'due_date' => 'date:Y-m-d'];
    }

    /**
     * A customer's orders by email, newest first: paid, refunded, or added by the team; not abandoned checkouts.
     * The address is compared again in PHP because MySQL treats accented lookalikes ("gmaíl.com") as equal.
     *
     * @return Collection<int, Order>
     */
    public static function ofCustomer(string $email): Collection
    {
        return static::whereRaw('lower(customer_email) = ?', [Str::lower($email)])
            ->where(fn ($q) => $q->whereIn('status', ['paid', 'refunded'])->orWhere('source', 'manual'))
            ->latest()->orderByDesc('id')->get()
            ->filter(fn (Order $o) => Str::lower($o->customer_email) === Str::lower($email))->values();
    }

    public function canRequestCancellation(): bool
    {
        return $this->status === 'paid' && ! $this->cancel_requested_at && ! in_array($this->stage, ['delivered', 'support'], true);
    }

    /** Orders added by the team are paid from the customer's order page; website orders are paid at checkout. */
    public function canPay(): bool
    {
        return $this->source === 'manual' && $this->status === 'pending' && (float) $this->amount >= DiscountCode::MIN_TOTAL && app(StripeCheckout::class)->enabled();
    }

    /** The customer's private order page. Whoever has this link can see the order, so it is only emailed to the customer. */
    public function trackingUrl(): string
    {
        return config('app.site_url').'/order/'.$this->reference.'?'.http_build_query(['key' => $this->access_key]);
    }

    /**
     * A first due date from the longest delivery time among the items ("3 – 4 weeks" → 4 weeks after payment).
     * Only an estimate: the team can change it in the admin.
     */
    public function estimateDueDate(CarbonInterface $from): ?CarbonInterface
    {
        $days = $this->items->map(function (OrderItem $item) {
            if (! preg_match('/(\d+)(?:\s*(?:–|-|to)\s*(\d+))?\s*(day|week|month)/i', (string) ($item->details['delivery_time'] ?? ''), $m)) {
                return 0;
            }

            return (int) ($m[2] ?: $m[1]) * ['day' => 1, 'week' => 7, 'month' => 30][strtolower($m[3])];
        })->max();

        return $days ? $from->copy()->addDays($days) : null;
    }

    protected static function booted(): void
    {
        static::creating(function (Order $order) {
            // Short, readable and unguessable enough to quote in emails, e.g. LT-261030-7KQ2M.
            $order->reference ??= 'LT-'.now()->format('ymd').'-'.Str::upper(Str::random(5));
            $order->access_key ??= Str::random(40);
        });
    }
}
