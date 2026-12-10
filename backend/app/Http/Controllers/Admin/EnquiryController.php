<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Enquiry;
use App\Models\EnquiryNote;
use App\Support\Csv;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class EnquiryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $this->filters($request);

        return response()->json(
            Enquiry::filtered($filters)->withCount('notes')->latest()->orderByDesc('id')->paginate((int) ($filters['per_page'] ?? 25)),
        );
    }

    public function export(Request $request): StreamedResponse
    {
        $rows = Enquiry::filtered($this->filters($request))->latest()->orderByDesc('id')->lazy()->map(fn (Enquiry $e) => [
            $e->id, $e->created_at->format('Y-m-d H:i'), $e->name, $e->email, $e->company, $e->service, $e->budget, $e->timeline, Enquiry::STATUSES[$e->status] ?? $e->status, $e->idea,
        ]);

        return Csv::download('enquiries-'.now()->format('Y-m-d').'.csv', ['ID', 'Received', 'Name', 'Email', 'Company', 'Service', 'Budget', 'Timeline', 'Status', 'Project details'], $rows);
    }

    private function filters(Request $request): array
    {
        return $request->validate([
            'status' => ['nullable', Rule::in(array_keys(Enquiry::STATUSES))],
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', Rule::in([5, 10, 25, 50])],
        ]);
    }

    public function notes(Enquiry $enquiry): JsonResponse
    {
        return response()->json(['data' => $enquiry->notes()->with('user:id,name')->get()]);
    }

    public function addNote(Request $request, Enquiry $enquiry): JsonResponse
    {
        $data = $request->validate(['body' => ['required', 'string', 'max:2000']]);
        $note = $enquiry->notes()->create(['user_id' => $request->user()->id, 'body' => $data['body']]);

        return response()->json(['data' => $note->load('user:id,name')], 201);
    }

    /** Authors remove their own notes; administrators (role 0) can remove any. */
    public function deleteNote(Request $request, Enquiry $enquiry, EnquiryNote $note): JsonResponse
    {
        abort_unless($note->enquiry_id === $enquiry->id, 404);
        abort_unless($note->user_id === $request->user()->id || $request->user()->role_id === 0, 403);
        $note->delete();

        return response()->json(null, 204);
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
