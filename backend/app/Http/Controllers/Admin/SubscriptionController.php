<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Subscription;
use App\Support\Csv;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Who is on a monthly plan. Read-only: customers cancel from their account, the team refunds or cancels in Stripe. */
class SubscriptionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $this->filters($request);

        return response()->json($this->query($filters)->paginate((int) ($filters['per_page'] ?? 25)));
    }

    public function export(Request $request): StreamedResponse
    {
        $rows = $this->query($this->filters($request))->lazy()->map(fn (Subscription $s) => [
            $s->reference, $s->created_at->format('Y-m-d H:i'), Subscription::STATUSES[$s->status] ?? $s->status, $s->customer_name, $s->customer_email, $s->company,
            $s->plan_name, $s->amount, $s->currency, $s->started_at?->format('Y-m-d'), $s->cancel_at?->format('Y-m-d'), $s->ended_at?->format('Y-m-d'), $s->stripe_subscription_id,
        ]);

        return Csv::download('subscriptions-'.now()->format('Y-m-d').'.csv', ['Reference', 'Created', 'Status', 'Customer', 'Email', 'Company', 'Plan', 'Monthly amount', 'Currency', 'Started', 'Cancels', 'Ended', 'Stripe subscription'], $rows);
    }

    private function filters(Request $request): array
    {
        return $request->validate([
            'status' => ['nullable', Rule::in(array_keys(Subscription::STATUSES))],
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', Rule::in([5, 10, 25, 50])],
        ]);
    }

    private function query(array $filters)
    {
        return Subscription::query()
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['q'] ?? null, fn ($q, $term) => $q->whereAny(['reference', 'customer_name', 'customer_email', 'company', 'plan_name'], 'like', "%{$term}%"))
            ->when($filters['from'] ?? null, fn ($q, $from) => $q->whereDate('created_at', '>=', $from))
            ->when($filters['to'] ?? null, fn ($q, $to) => $q->whereDate('created_at', '<=', $to))
            ->latest('id');
    }
}
