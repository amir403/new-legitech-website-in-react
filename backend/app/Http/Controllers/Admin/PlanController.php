<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Plan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Admin CRUD for monthly plans. Rules must match the pricing-plans fields in frontend/src/admin/content-types.ts. */
class PlanController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Plan::ordered()->get()]);
    }

    public function show(Plan $plan): JsonResponse
    {
        return response()->json(['data' => $plan]);
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(['data' => Plan::create($this->validated($request))], 201);
    }

    public function update(Request $request, Plan $plan): JsonResponse
    {
        $plan->update($this->validated($request));

        return response()->json(['data' => $plan]);
    }

    /** Existing subscribers keep paying for and seeing their plan: the subscription has its own copy of the name and price. */
    public function destroy(Plan $plan): JsonResponse
    {
        $plan->delete();

        return response()->json(null, 204);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:500'],
            'features' => ['present', 'array', 'max:20'],
            'features.*' => ['required', 'string', 'max:255'],
            'monthly_price' => ['nullable', 'required_if_accepted:is_active', 'numeric', 'decimal:0,2', 'min:1', 'max:99999'],
            'is_active' => ['required', 'boolean'],
            'sort_order' => ['required', 'integer', 'min:0', 'max:999'],
        ], ['monthly_price.required_if_accepted' => 'Set the monthly price before showing this plan.']);
    }
}
