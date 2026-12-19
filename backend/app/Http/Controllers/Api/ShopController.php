<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Support\Price;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

/** Public shop. Only active products that have at least one option. Product and ProductOption flush CACHE_KEY on save/delete. */
class ShopController extends Controller
{
    public const CACHE_KEY = 'shop';

    public function index(): JsonResponse
    {
        return response()->json(['data' => $this->products()]);
    }

    public function show(string $slug): JsonResponse
    {
        $products = collect($this->products());
        $product = $products->firstWhere('slug', $slug) ?? abort(404);
        $related = $products->where('slug', '!=', $slug)->sortByDesc(fn ($p) => $p['category'] === $product['category'])->take(3)->values();

        return response()->json(['data' => [...$product, 'related' => $related]]);
    }

    private function products(): array
    {
        return Cache::remember(self::CACHE_KEY, 3600, fn () => Product::active()->ordered()->has('options')->with('options')->get()
            ->map(fn (Product $p) => [
                'id' => $p->id,
                'slug' => $p->slug,
                'name' => $p->name,
                'category' => $p->category,
                'summary' => $p->summary,
                'description' => $p->description,
                'includes' => $p->includes,
                'image' => $p->image,
                'brief_fields' => $p->brief_fields,
                'is_featured' => $p->is_featured,
                'price_display' => Price::range($p->options->min('price'), $p->options->max('price')),
                'options' => $p->options->map(fn ($o) => [
                    'id' => $o->id, 'name' => $o->name, 'revisions' => $o->revisions,
                    'delivery_time' => $o->delivery_time, 'price' => (float) $o->price,
                ])->all(),
            ])->all());
    }
}
