<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ProductRequest;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/** Admin CRUD for shop products. Options come with the product; ones sent with their id keep it, so carts that point at them still work. */
class ProductController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Product::with('options')->ordered()->get()]);
    }

    public function show(Product $product): JsonResponse
    {
        return response()->json(['data' => $product->load('options')]);
    }

    public function store(ProductRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->save(new Product, $request->validated())], 201);
    }

    public function update(ProductRequest $request, Product $product): JsonResponse
    {
        return response()->json(['data' => $this->save($product, collect($request->validated())->except('slug')->all())]);
    }

    public function destroy(Product $product): JsonResponse
    {
        $product->delete();

        return response()->json(null, 204);
    }

    private function save(Product $product, array $data): Product
    {
        return DB::transaction(function () use ($product, $data) {
            $product->fill(collect($data)->except('options')->all())->save();
            $kept = [];
            foreach (array_values($data['options']) as $i => $option) {
                $values = [...collect($option)->except('id')->all(), 'sort_order' => $i + 1];
                $existing = isset($option['id']) ? $product->options()->find($option['id']) : null;
                $kept[] = $existing ? tap($existing)->update($values)->id : $product->options()->create($values)->id;
            }
            $product->options()->whereNotIn('id', $kept)->get()->each->delete();

            return $product->load('options');
        });
    }
}
