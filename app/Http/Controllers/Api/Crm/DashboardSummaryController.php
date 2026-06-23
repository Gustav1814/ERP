<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DashboardSummaryController extends Controller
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

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);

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

        $last7Days = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = $now->copy()->subDays($i);
            $key = $day->toDateString();
            $count = DB::table('erp_orders')
                ->whereNull('deleted_at')
                ->whereDate('created_at', $key)
                ->count();
            $last7Days[] = [
                'date' => $key,
                'day' => $day->format('D'),
                'orders' => $count,
            ];
        }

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
            ->limit(5)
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

        return response()->json([
            'data' => [
                'companies_count' => $companiesCount,
                'orders_count' => $ordersCount,
                'in_progress' => $inProgress,
                'completed' => $completed,
                'new_companies' => $newCompanies,
                'new_from_crm_24h' => $newFromCrm24h,
                'last_7_days' => $last7Days,
                'recent_orders' => $recentOrders,
                'industry_data' => $industryData,
            ],
        ]);
    }
}
