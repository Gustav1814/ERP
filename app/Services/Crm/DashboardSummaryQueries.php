<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DashboardSummaryQueries
{
    private const IN_PROGRESS_STATUSES = [
        'Qualify - Contacted',
        'Qualify - Meeting Scheduled',
        'Contract - Pending Contract',
        'Contract - Reviewing Contract',
        'Scheduled',
        'Sorting Pending',
        'Sorting In Progress',
    ];

    private const COMPLETED_STATUSES = [
        'Completed',
        'Picked Up',
        'Delivered',
    ];

    /**
     * @return array{
     *     companies_count: int,
     *     orders_count: int,
     *     in_progress: int,
     *     completed: int,
     *     new_companies: int,
     *     new_from_crm_24h: int,
     *     last_7_days: list<array{date: string, day: string, orders: int}>,
     *     recent_orders: \Illuminate\Support\Collection<int, array<string, mixed>>,
     *     industry_data: \Illuminate\Support\Collection<int, array{name: string, value: int}>
     * }
     */
    public static function build(int $recentOrderLimit = 5): array
    {
        $companiesCount = DB::table('companies')->count();
        $ordersCount = DB::table('erp_orders')->whereNull('deleted_at')->count();
        $newCompanies = DB::table('companies')->where('is_new', 1)->count();

        $inProgress = 0;
        $completed = 0;
        if (Schema::hasTable('erp_order_status_tracks')) {
            $inProgress = DB::table('erp_orders')
                ->whereNull('deleted_at')
                ->whereIn('status', self::IN_PROGRESS_STATUSES)
                ->count();
            $completed = DB::table('erp_orders')
                ->whereNull('deleted_at')
                ->whereIn('status', self::COMPLETED_STATUSES)
                ->count();
        }

        $now = now();
        $newFromCrm24h = DB::table('erp_orders')
            ->whereNull('deleted_at')
            ->where('source_system', 'like', '%crm%')
            ->where('created_at', '>=', $now->copy()->subDay())
            ->count();

        $last7Days = self::buildLast7DaysOrderTrend($now);

        $recentOrders = DB::table('erp_orders as o')
            ->join('companies as c', 'c.id', '=', 'o.company_id')
            ->whereNull('o.deleted_at')
            ->select([
                'o.id',
                'o.source_order_id',
                'o.company_id',
                'c.name as company_name',
                'c.customer_type',
                'o.created_at',
            ])
            ->orderByDesc('o.id')
            ->limit(max(1, $recentOrderLimit))
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'source_order_id' => $row->source_order_id,
                'company_id' => (int) $row->company_id,
                'company_name' => $row->company_name,
                'customer_type' => $row->customer_type ?? '',
                'created_at' => $row->created_at,
            ]);

        $industryData = DB::table('companies')
            ->selectRaw("COALESCE(NULLIF(TRIM(customer_type), ''), 'Unassigned') as label, COUNT(*) as count")
            ->groupBy('label')
            ->orderByDesc('count')
            ->limit(10)
            ->get()
            ->map(fn ($row) => ['name' => $row->label, 'value' => (int) $row->count]);

        return [
            'companies_count' => $companiesCount,
            'orders_count' => $ordersCount,
            'in_progress' => $inProgress,
            'completed' => $completed,
            'new_companies' => $newCompanies,
            'new_from_crm_24h' => $newFromCrm24h,
            'last_7_days' => $last7Days,
            'recent_orders' => $recentOrders,
            'industry_data' => $industryData,
        ];
    }

    /**
     * @return list<array{date: string, day: string, orders: int}>
     */
    public static function buildLast7DaysOrderTrend(?\Illuminate\Support\Carbon $now = null): array
    {
        $timezone = config('app.timezone');
        $today = ($now ?? now())->copy()->timezone($timezone)->startOfDay();
        $rangeStart = $today->copy()->subDays(6)->startOfDay();
        $rangeEnd = $today->copy()->endOfDay();

        $countsByDate = [];
        if (Schema::hasTable('erp_orders')) {
            $rows = DB::table('erp_orders')
                ->whereNull('deleted_at')
                ->where('created_at', '>=', $rangeStart)
                ->where('created_at', '<=', $rangeEnd)
                ->selectRaw('DATE(created_at) as order_date, COUNT(*) as order_count')
                ->groupBy('order_date')
                ->get();

            foreach ($rows as $row) {
                $countsByDate[(string) $row->order_date] = (int) $row->order_count;
            }
        }

        $trend = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = $today->copy()->subDays($i);
            $key = $day->toDateString();
            $trend[] = [
                'date' => $key,
                'day' => $day->format('D'),
                'orders' => $countsByDate[$key] ?? 0,
            ];
        }

        return $trend;
    }
}
