<?php

namespace App\Http\Requests\Admin;

use App\Models\Product;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Create/replace a shop product with its options and brief questions. Must match the shop-products fields in frontend/src/admin/content-types.ts. */
class ProductRequest extends FormRequest
{
    public function rules(): array
    {
        $text = ['required', 'string', 'max:255'];
        $product = $this->route('product');

        return [
            // Fixed after creation (site links depend on it); the controller ignores it on update.
            'slug' => $product ? ['sometimes'] : ['required', 'string', 'max:120', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', 'unique:products,slug'],
            'name' => $text,
            'category' => ['required', Rule::in(Product::CATEGORIES)],
            'summary' => $text,
            'description' => ['required', 'string', 'max:5000'],
            'includes' => ['present', 'array', 'max:20'],
            'includes.*' => $text,
            'image' => ['nullable', 'string', 'max:255', 'starts_with:/storage/'],
            'brief_fields' => ['present', 'array', 'max:20'],
            'brief_fields.*.label' => [...$text, 'distinct'],
            'brief_fields.*.kind' => ['required', Rule::in(Product::BRIEF_KINDS)],
            'brief_fields.*.required' => ['required', 'boolean'],
            'options' => ['required', 'array', 'min:1', 'max:10'],
            'options.*.id' => ['nullable', 'integer'],
            'options.*.name' => [...$text, 'distinct'],
            'options.*.revisions' => $text,
            'options.*.delivery_time' => $text,
            'options.*.price' => ['required', 'numeric', 'min:1', 'max:99999'],
            'is_active' => ['required', 'boolean'],
            'is_featured' => ['required', 'boolean'],
            'sort_order' => ['required', 'integer', 'min:0', 'max:999'],
        ];
    }
}
