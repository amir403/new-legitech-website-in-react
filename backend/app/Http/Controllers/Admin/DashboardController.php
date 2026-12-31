<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Enquiry;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    private const TABLES = [
        'services' => 'services', 'insights' => 'insights', 'work-concepts' => 'work_concepts',
        'industries' => 'industries', 'team' => 'team_members', 'enquiries' => 'enquiries',
        'orders' => 'orders', 'pricing-packages' => 'packages', 'pricing-addons' => 'addons',
        'pricing-bundles' => 'bundles', 'pricing-categories' => 'pricing_categories',
        'users' => 'users', 'roles' => 'roles', 'shop-products' => 'products', 'shop-discounts' => 'discount_codes',
        'pricing-plans' => 'plans', 'subscriptions' => 'subscriptions',
    ];

    public function index(Request $request)
    {
        $stats = [];
        foreach (self::TABLES as $module => $table) {
            $stats[] = ['module' => $module, 'label' => AccessController::MODULES[$module], 'value' => DB::table($table)->count()];
        }
        $today = now()->startOfDay();
        $start = $today->copy()->subDays(6);
        $daily = fn (string $table) => DB::table($table)
            ->selectRaw('DATE(created_at) AS day, COUNT(*) AS total')
            ->whereBetween('created_at', [$start, $today->copy()->endOfDay()])
            ->groupByRaw('DATE(created_at)')->pluck('total', 'day');

        $orders = $daily('orders');
        $enquiries = $daily('enquiries');
        $activity = [];
        for ($day = $start->copy(); $day <= $today; $day->addDay()) {
            $date = $day->toDateString();
            $activity[] = ['label' => $day->format('D j'), 'orders' => (int) ($orders[$date] ?? 0), 'enquiries' => (int) ($enquiries[$date] ?? 0)];
        }

        $statusCounts = Order::query()->selectRaw('status, COUNT(*) AS total')->groupBy('status')->pluck('total', 'status');
        $orderStatuses = [];
        foreach (Order::STATUSES as $key => $label) {
            $orderStatuses[] = ['label' => $label, 'value' => (int) ($statusCounts[$key] ?? 0)];
        }

        // Latest changes made in the admin, for users allowed to see the activity log.
        $recent = $request->user()->hasModule('activity') ? ActivityLog::with('user:id,name')->latest('id')->limit(8)->get() : [];

        $user = $request->user();
        $revenue = null;
        if ($user->hasModule('orders')) {
            $paid = fn () => Order::where('status', 'paid');
            $revenue = [
                'month' => (float) $paid()->where('paid_at', '>=', now()->startOfMonth())->sum('amount'),
                'total' => (float) $paid()->sum('amount'),
                'orders' => $paid()->count(),
            ];
        }

        // Hidden or unpublished items, so nothing half-finished is forgotten.
        $drafts = [];
        $hidden = [
            'services' => ['services', 'is_published'], 'work-concepts' => ['work_concepts', 'is_published'],
            'industries' => ['industries', 'is_published'], 'team' => ['team_members', 'is_published'],
            'pricing-packages' => ['packages', 'is_active'], 'pricing-addons' => ['addons', 'is_active'], 'pricing-bundles' => ['bundles', 'is_active'],
            'pricing-plans' => ['plans', 'is_active'], 'shop-products' => ['products', 'is_active'],
        ];
        foreach ($hidden as $module => [$table, $column]) {
            if ($user->hasModule($module) && $count = DB::table($table)->where($column, false)->count()) {
                $drafts[] = ['module' => $module, 'label' => AccessController::MODULES[$module], 'value' => $count, 'note' => 'hidden'];
            }
        }
        if ($user->hasModule('insights')) {
            if ($count = DB::table('insights')->whereNull('published_at')->count()) {
                $drafts[] = ['module' => 'insights', 'label' => 'Insights', 'value' => $count, 'note' => 'drafts'];
            }
            if ($count = DB::table('insights')->where('published_at', '>', now())->count()) {
                $drafts[] = ['module' => 'insights', 'label' => 'Insights', 'value' => $count, 'note' => 'scheduled'];
            }
        }

        // Work waiting on the team: paid orders not yet delivered (soonest due first) and enquiries not yet answered.
        $inProgress = null;
        if ($user->hasModule('orders')) {
            $open = fn () => Order::where('status', 'paid')->whereNotIn('stage', ['delivered', 'support']);
            $inProgress = [
                'count' => $open()->count(),
                'overdue' => $open()->whereDate('due_date', '<', $today)->count(),
                'items' => $open()->orderByRaw('due_date IS NULL')->orderBy('due_date')->limit(6)
                    ->get(['id', 'reference', 'customer_name', 'item_name', 'stage', 'due_date'])
                    ->map(fn (Order $o) => [...$o->only('id', 'reference', 'customer_name', 'item_name'), 'stage' => Order::STAGES[$o->stage] ?? $o->stage, 'due_date' => $o->due_date?->toDateString()]),
            ];
        }
        $newEnquiries = null;
        if ($user->hasModule('enquiries')) {
            $newEnquiries = [
                'count' => Enquiry::where('status', 'new')->count(),
                'items' => Enquiry::where('status', 'new')->latest()->limit(5)->get(['id', 'name', 'company', 'service', 'created_at']),
            ];
        }

        return compact('stats', 'activity', 'orderStatuses', 'recent', 'revenue', 'drafts', 'inProgress', 'newEnquiries');
    }

    public function notifications(Request $request)
    {
        $items = collect();
        if ($request->user()->hasModule('enquiries')) {
            $items = $items->concat(Enquiry::where('status', 'new')->latest()->limit(5)->get()
                ->map(fn (Enquiry $item) => ['label' => 'New enquiry #'.$item->id, 'to' => '/admin/enquiries', 'date' => $item->created_at]));
        }
        if ($request->user()->hasModule('orders')) {
            $items = $items->concat(Order::where('status', 'paid')->where('paid_at', '>=', now()->subDays(7))
                ->latest('paid_at')->limit(5)->get()->map(fn (Order $item) => [
                    'label' => 'Paid order '.$item->reference, 'to' => '/admin/orders', 'date' => $item->paid_at,
                ]));
            $items = $items->concat(Order::whereNotNull('cancel_requested_at')->whereNull('cancel_closed_at')
                ->latest('cancel_requested_at')->limit(5)->get()->map(fn (Order $item) => [
                    'label' => 'Cancellation request '.$item->reference, 'to' => '/admin/orders?q='.$item->reference, 'date' => $item->cancel_requested_at,
                ]));
        }

        // Drives the "new" badge next to Enquiries in the sidebar.
        $unread = $request->user()->hasModule('enquiries') ? Enquiry::where('status', 'new')->count() : 0;

        return ['data' => $items->sortByDesc('date')->take(5)->values(), 'unread' => $unread];
    }
}
