<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['item_type', 'item_id', 'quantity', 'name', 'amount', 'details'])]
class OrderItem extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'details' => 'array'];
    }

    /**
     * What the item included when it was bought, kept on the order so the customer's page
     * doesn't change if the package is edited or removed later.
     */
    public static function detailsFor(Package|Bundle|Addon $item): array
    {
        return match (true) {
            $item instanceof Package => [
                'description' => $item->description,
                'delivery_time' => $item->delivery_time,
                'revisions' => $item->revisions,
                'support_period' => $item->support_period,
                'features' => $item->features->map->only('label', 'value')->values()->all(),
            ],
            $item instanceof Bundle => [
                'description' => $item->description,
                'includes' => array_values(array_filter([$item->package?->name ? $item->package->name.' package' : null, ...$item->addons->pluck('name')])),
                'delivery_time' => $item->package?->delivery_time,
            ],
            default => ['description' => $item->description],
        };
    }
}
