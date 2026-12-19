<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

/** A code typed at checkout. used_count only goes up when an order using it is paid. */
#[Fillable(['code', 'type', 'value', 'applies_to', 'min_order', 'starts_at', 'ends_at', 'max_uses', 'is_active'])]
class DiscountCode extends Model
{
    /** Stripe will not charge less than this, so a discount never takes the total below it. */
    public const MIN_TOTAL = 0.50;

    protected function casts(): array
    {
        return ['value' => 'decimal:2', 'min_order' => 'decimal:2', 'starts_at' => 'datetime', 'ends_at' => 'datetime', 'is_active' => 'boolean'];
    }

    protected function code(): Attribute
    {
        return Attribute::set(fn (string $value) => strtoupper(trim($value)));
    }

    /**
     * The discount in pounds for a cart worth $subtotal; $shop says whether it holds shop products or packages.
     * Throws a validation error on discount_code that says why a code can't be used.
     */
    public static function discountFor(string $code, float $subtotal, bool $shop): array
    {
        $fail = fn (string $message) => throw ValidationException::withMessages(['discount_code' => $message]);
        $discount = self::where('code', strtoupper(trim($code)))->where('is_active', true)->first();

        if (! $discount || ($discount->starts_at && $discount->starts_at->isFuture()) || ($discount->ends_at && $discount->ends_at->isPast())) {
            $fail('This code is not valid.');
        }
        if ($discount->max_uses && $discount->used_count >= $discount->max_uses) {
            $fail('This code has already been used up.');
        }
        if ($discount->applies_to !== 'all' && ($discount->applies_to === 'shop') !== $shop) {
            $fail($shop ? 'This code is for pricing packages, not shop items.' : 'This code is for shop items, not pricing packages.');
        }
        if ($discount->min_order && $subtotal < (float) $discount->min_order) {
            $fail('This code needs an order of at least £'.number_format((float) $discount->min_order, 2).'.');
        }

        $amount = $discount->type === 'percent' ? $subtotal * min(100, (float) $discount->value) / 100 : (float) $discount->value;

        return [$discount->code, round(max(0, min($amount, $subtotal - self::MIN_TOTAL)), 2)];
    }
}
