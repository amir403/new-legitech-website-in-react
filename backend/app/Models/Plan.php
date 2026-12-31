<?php

namespace App\Models;

use App\Models\Concerns\FlushesPricingCache;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/** A monthly plan. A new price only applies to new subscribers. */
#[Fillable(['name', 'description', 'features', 'monthly_price', 'is_active', 'sort_order'])]
class Plan extends Model
{
    use FlushesPricingCache;

    protected function casts(): array
    {
        return ['features' => 'array', 'monthly_price' => 'decimal:2', 'is_active' => 'boolean'];
    }

    /** On sale: switched on, and with a price. */
    #[Scope]
    protected function active(Builder $query): void
    {
        $query->where('is_active', true)->whereNotNull('monthly_price');
    }

    #[Scope]
    protected function ordered(Builder $query): void
    {
        $query->orderBy('sort_order')->orderBy('id');
    }
}
