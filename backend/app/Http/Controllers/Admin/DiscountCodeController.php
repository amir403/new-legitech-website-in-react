<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\DiscountCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Admin CRUD for discount codes. Rules must match the shop-discounts fields in frontend/src/admin/content-types.ts. */
class DiscountCodeController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => DiscountCode::latest()->get()]);
    }

    public function show(DiscountCode $discountCode): JsonResponse
    {
        return response()->json(['data' => $discountCode]);
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(['data' => DiscountCode::create($this->validated($request))], 201);
    }

    public function update(Request $request, DiscountCode $discountCode): JsonResponse
    {
        $discountCode->update($this->validated($request, $discountCode));

        return response()->json(['data' => $discountCode]);
    }

    public function destroy(DiscountCode $discountCode): JsonResponse
    {
        $discountCode->delete();

        return response()->json(null, 204);
    }

    private function validated(Request $request, ?DiscountCode $code = null): array
    {
        $request->merge(['code' => strtoupper(trim((string) $request->input('code')))]);

        return $request->validate([
            'code' => ['required', 'string', 'max:40', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('discount_codes', 'code')->ignore($code)],
            'type' => ['required', Rule::in(['percent', 'fixed'])],
            'value' => ['required', 'numeric', 'min:0.01', 'max:99999', Rule::when($request->input('type') === 'percent', 'max:100')],
            'applies_to' => ['required', Rule::in(['all', 'shop', 'packages'])],
            'min_order' => ['nullable', 'numeric', 'min:0', 'max:99999'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
            'max_uses' => ['required', 'integer', 'min:0', 'max:1000000'],
            'is_active' => ['required', 'boolean'],
        ], ['code.regex' => 'Use letters, numbers, dashes and underscores only.']);
    }
}
