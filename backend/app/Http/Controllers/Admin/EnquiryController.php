<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Enquiry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EnquiryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(array_keys(Enquiry::STATUSES))],
            'per_page' => ['sometimes', 'integer', Rule::in([5, 10, 25, 50])],
        ]);

        return response()->json(
            Enquiry::when($request->status, fn ($q, $status) => $q->where('status', $status))->latest()->orderByDesc('id')->paginate((int) ($filters['per_page'] ?? 25)),
        );
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(['data' => Enquiry::create($this->validated($request))], 201);
    }

    private function validated(Request $request, ?Enquiry $enquiry = null): array
    {
        $rules = Enquiry::submissionRules();
        if ($enquiry) {
            // Keep previously accepted choices editable after a service has been renamed.
            $rules['service'] = ['required', Rule::in([...Enquiry::serviceOptions(), $enquiry->service])];
            $rules['budget'] = ['required', Rule::in([...Enquiry::BUDGETS, $enquiry->budget])];
            $rules['timeline'] = ['required', Rule::in([...Enquiry::TIMELINES, $enquiry->timeline])];
        }

        return $request->validate([...$rules, 'status' => ['required', Rule::in(array_keys(Enquiry::STATUSES))]]);
    }

    public function update(Request $request, Enquiry $enquiry): JsonResponse
    {
        $enquiry->update($request->isMethod('PUT')
            ? $this->validated($request, $enquiry)
            : $request->validate(['status' => ['required', Rule::in(array_keys(Enquiry::STATUSES))]]));

        return response()->json(['data' => $enquiry]);
    }

    public function destroy(Enquiry $enquiry): JsonResponse
    {
        $enquiry->delete();

        return response()->json(null, 204);
    }
}
