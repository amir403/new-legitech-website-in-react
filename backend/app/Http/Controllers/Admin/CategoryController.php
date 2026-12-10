<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\PricingCategory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CategoryController extends Controller
{
    public function index()
    {
        return ['data' => PricingCategory::ordered()->get()];
    }

    public function store(Request $request)
    {
        return response()->json(['data' => PricingCategory::create($this->validated($request))], 201);
    }

    public function show(PricingCategory $category)
    {
        return ['data' => $category];
    }

    public function update(Request $request, PricingCategory $category)
    {
        $category->update($this->validated($request, $category));

        return ['data' => $category];
    }

    public function destroy(PricingCategory $category)
    {
        DB::transaction(function () use ($category) {
            $category = PricingCategory::lockForUpdate()->findOrFail($category->id);
            abort_if($category->packages()->exists() || $category->addons()->exists() || $category->bundles()->exists(), 409, 'Move associated pricing items before deleting this category.');
            $category->delete();
        });

        return response()->noContent();
    }

    private function validated(Request $request, ?PricingCategory $category = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'alpha_dash:ascii', 'max:255', Rule::unique('pricing_categories')->ignore($category?->id)],
            'sort_order' => ['required', 'integer', 'between:0,65535'],
        ]);
    }
}
