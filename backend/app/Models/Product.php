<?php

namespace App\Models;

use App\Http\Controllers\Api\ShopController;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Cache;

/** A digital shop product. Its price comes from its options; only is_active products are public. */
#[Fillable(['slug', 'name', 'category', 'summary', 'description', 'includes', 'image', 'brief_fields', 'is_active', 'is_featured', 'sort_order'])]
class Product extends Model
{
    public const CATEGORIES = ['Logo & brand', 'Print', 'Digital', 'Social media'];

    public const BRIEF_KINDS = ['text', 'textarea', 'colours', 'upload_note'];

    /** Starting brief questions per kind of product; the admin form offers them and the seeder uses them. */
    public const BRIEF_PRESETS = [
        'Logo' => [
            ['Company name', 'text', true], ['Tagline', 'text', false], ['Colours you like', 'colours', false],
            ['Style and ideas', 'textarea', false], ['You can upload a sketch, your old logo or an idea after payment.', 'upload_note', false],
        ],
        'Business card' => [
            ['Name', 'text', true], ['Job title', 'text', false], ['Phone', 'text', false], ['Email', 'text', true],
            ['Website', 'text', false], ['Address', 'textarea', false], ['Text for the back', 'textarea', false],
        ],
        'Letterhead' => [
            ['Company name', 'text', true], ['Address', 'textarea', true], ['Phone', 'text', false], ['Email', 'text', false],
            ['Website', 'text', false], ['Company registration / VAT number line', 'text', false],
        ],
        'Email signature' => [
            ['Name', 'text', true], ['Job title', 'text', false], ['Phone', 'text', false], ['Email', 'text', true],
            ['Website', 'text', false], ['Social links', 'textarea', false], ['Banner text', 'text', false],
        ],
    ];

    /** @return list<array{label: string, kind: string, required: bool}> */
    public static function preset(string $name): array
    {
        return array_map(fn ($f) => ['label' => $f[0], 'kind' => $f[1], 'required' => $f[2]], self::BRIEF_PRESETS[$name]);
    }

    protected function casts(): array
    {
        return ['includes' => 'array', 'brief_fields' => 'array', 'is_active' => 'boolean', 'is_featured' => 'boolean'];
    }

    protected static function booted(): void
    {
        $flush = fn () => Cache::forget(ShopController::CACHE_KEY);
        static::saved($flush);
        static::deleted($flush);
    }

    public function options(): HasMany
    {
        return $this->hasMany(ProductOption::class)->orderBy('sort_order');
    }

    #[Scope]
    protected function active(Builder $query): void
    {
        $query->where('is_active', true);
    }

    #[Scope]
    protected function ordered(Builder $query): void
    {
        $query->orderBy('sort_order')->orderBy('name');
    }
}
