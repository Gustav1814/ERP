<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class MarketplacePendingOrdersController extends Controller
{
    private const LISTED_PK_STATUSES = [
        'FBA Listing Created',
        'FBM Listing Created',
        'Other Markets - listed',
    ];

    public function index(Request $request): JsonResponse
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return response()->json(['data' => [], 'meta' => $this->emptyMeta()]);
        }

        $search = mb_strtolower(trim((string) $request->input('search', '')));
        $perPage = max(1, min((int) $request->input('per_page', 50), 200));
        $page = max(1, (int) $request->input('page', 1));

        $pendingOrderIds = DB::table('erp_order_inventory_summary_rows as rows')
            ->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->whereNull('orders.deleted_at')
            ->whereNotNull('rows.marketplace_pushed_at')
            ->whereNull('rows.marketplace_processed_at')
            ->where(function ($query): void {
                $query->whereNull('rows.pk_status')
                    ->orWhere('rows.pk_status', '')
                    ->orWhereNotIn('rows.pk_status', self::LISTED_PK_STATUSES);
            })
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary'])
            ->distinct()
            ->pluck('rows.erp_order_id');

        if ($pendingOrderIds->isEmpty()) {
            return response()->json(['data' => [], 'meta' => $this->emptyMeta()]);
        }

        $query = DB::table('erp_orders as orders')
            ->join('companies', 'companies.id', '=', 'orders.company_id')
            ->whereIn('orders.id', $pendingOrderIds)
            ->whereNull('orders.deleted_at');

        if ($search !== '') {
            $query->where(function ($q) use ($search): void {
                $q->whereRaw('LOWER(orders.source_order_id) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(companies.name) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('CAST(orders.id AS CHAR) LIKE ?', ["%{$search}%"]);
            });
        }

        $total = $query->count();
        $lastPage = max(1, (int) ceil($total / $perPage));

        $orders = (clone $query)
            ->select([
                'orders.id',
                'orders.source_order_id',
                'orders.company_id',
                'orders.marketplace_pushed_at as order_pushed_at',
                'orders.created_at',
                'companies.name as company_name',
            ])
            ->orderByDesc('orders.id')
            ->offset(($page - 1) * $perPage)
            ->limit($perPage)
            ->get();

        $orderIds = $orders->pluck('id');
        $metrics = $this->computeRowMetrics($orderIds);

        $data = $orders->map(function ($order) use ($metrics) {
            $m = $metrics[(int) $order->id] ?? ['total' => 0, 'pushed' => 0, 'pending' => 0, 'today_pushed' => 0, 'unlisted' => 0];

            return [
                'id' => (int) $order->id,
                'source_order_id' => $order->source_order_id,
                'company_id' => (int) $order->company_id,
                'company_name' => $order->company_name,
                'order_pushed_at' => $order->order_pushed_at,
                'created_at' => $order->created_at,
                'total_rows' => $m['total'],
                'pushed_rows' => $m['pushed'],
                'pending_rows' => $m['pending'],
                'today_pushed_rows' => $m['today_pushed'],
                'unlisted_rows' => $m['unlisted'],
            ];
        })->values();

        return response()->json([
            'data' => $data,
            'meta' => [
                'current_page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'last_page' => $lastPage,
            ],
        ]);
    }

    /**
     * @return array<int, array{total: int, pushed: int, pending: int, today_pushed: int}>
     */
    private function computeRowMetrics($orderIds): array
    {
        if ($orderIds->isEmpty()) {
            return [];
        }

        $today = now()->toDateString();

        $rows = DB::table('erp_order_inventory_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->select([
                'erp_order_id',
                'marketplace_pushed_at',
                'marketplace_processed_at',
                'marketplace_unlisted_at',
                'pk_status',
            ])
            ->get();

        $metrics = [];
        foreach ($rows as $row) {
            $orderId = (int) $row->erp_order_id;
            if (! isset($metrics[$orderId])) {
                $metrics[$orderId] = ['total' => 0, 'pushed' => 0, 'pending' => 0, 'today_pushed' => 0, 'unlisted' => 0];
            }
            $metrics[$orderId]['total']++;

            if (! $row->marketplace_pushed_at) {
                continue;
            }
            $metrics[$orderId]['pushed']++;

            if (str_starts_with((string) $row->marketplace_pushed_at, $today)) {
                $metrics[$orderId]['today_pushed']++;
            }

            if (! $row->marketplace_processed_at) {
                $pk = trim((string) ($row->pk_status ?? ''));
                if ($pk === '' || ! in_array($pk, self::LISTED_PK_STATUSES, true)) {
                    $metrics[$orderId]['pending']++;
                }
                if (Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlisted_at')
                    && $row->marketplace_unlisted_at) {
                    $metrics[$orderId]['unlisted']++;
                }
            }
        }

        return $metrics;
    }

    private function emptyMeta(): array
    {
        return [
            'current_page' => 1,
            'per_page' => 50,
            'total' => 0,
            'last_page' => 1,
        ];
    }
}
