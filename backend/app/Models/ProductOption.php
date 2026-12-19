<?php

namespace App\Models;

use App\Http\Controllers\Api\ShopController;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Cache;

/** One way to buy a product, e.g. "3 revisions" for £40. */
#[Fillable(['name', 'revisions', 'delivery_time', 'price', 'sort_order'])]
class ProductOption extends Model
{
    protected function casts(): array
    {
        return ['price' => 'decimal:2'];
    }

    protected static function booted(): void
    {
        $flush = fn () => Cache::forget(ShopController::CACHE_KEY);
        static::saved($flush);
        static::deleted($flush);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
