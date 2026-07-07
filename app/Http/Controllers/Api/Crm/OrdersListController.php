<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderListSummaryHydrator;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Server-side paginated, filtered, searched orders list for the main Orders page.
 * Replaces the previous "load all companies + all orders, paginate in the browser" flow.
 */
class OrdersListController extends Controller
{
    private const MAX_PER_PAGE = 200;

    public function index(Request $request)
    {
        $perPage = (int) $request->input('per_page', 50);
        $perPage = max(1, min($perPage, self::MAX_PER_PAGE));
        $page = max(1, (int) $request->input('page', 1));

        $search = trim((string) $request->input('search', ''));
        $statuses = $this->stringArray($request->input('statuses'));
        $companies = $this->stringArray($request->input('companies'));
        $services = $this->stringArray($request->input('services'));
        $pickupFrom = trim((string) $request->input('pickup_from', ''));
        $pickupTo = trim((string) $request->input('pickup_to', ''));

        $query = ErpOrder::query()
            ->select([
                'id', 'company_id', 'source_system', 'source_order_id', 'title',
                'type_of_equipment', 'quantity', 'estimate_value', 'pickup_cost',
                'pickup_cost_status', 'status', 'qualify_status', 'data_destruction_type',
                'message', 'start_date', 'pickup_date', 'serialization_pending_at',
                'picked_up_at', 'marketplace_pushed_at', 'pickup_address_id',
                'created_at', 'updated_at',
            ])
            ->with(['company:id,name,project_manager,primary_contact_name,primary_contact_user_id,primary_email,primary_phone,customer_type,lead_channel,hear_about_us,created_at']);

        $this->applyFilters($query, $search, $statuses, $companies, $services, $pickupFrom, $pickupTo);

        $total = (clone $query)->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $page = min($page, $lastPage);

        $orders = $query
            ->orderByRaw('CASE WHEN pickup_date IS NULL THEN 1 ELSE 0 END asc')
            ->orderBy('pickup_date', 'desc')
            ->orderBy('id', 'desc')
            ->forPage($page, $perPage)
            ->get();

        OrderListSummaryHydrator::hydrate($orders);

        return response()->json([
            'data' => $orders->values(),
            'meta' => [
                'current_page' => $page,
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'total' => $total,
                'totals' => $this->buildTotals(),
                'filter_option_counts' => $this->buildFilterOptionCounts(),
            ],
        ]);
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder<ErpOrder>  $query
     * @param  array<int, string>  $statuses
     * @param  array<int, string>  $companies
     * @param  array<int, string>  $services
     */
    private function applyFilters(
        $query,
        string $search,
        array $statuses,
        array $companies,
        array $services,
        string $pickupFrom,
        string $pickupTo,
    ): void {
        if ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($like) {
                $q->where('source_order_id', 'like', $like)
                    ->orWhereHas('company', fn ($c) => $c->where('name', 'like', $like));
            });
        }

        if ($companies !== []) {
            $query->whereHas('company', fn ($c) => $c->whereIn('name', $companies));
        }

        if ($pickupFrom !== '') {
            $query->whereDate('pickup_date', '>=', $pickupFrom);
        }
        if ($pickupTo !== '') {
            $query->whereDate('pickup_date', '<=', $pickupTo);
        }

        if ($statuses !== []) {
            $query->whereExists(function ($q) use ($statuses) {
                $q->select(DB::raw(1))
                    ->from('erp_order_status_tracks as t')
                    ->whereColumn('t.erp_order_id', 'erp_orders.id')
                    ->whereIn('t.status', $statuses);
            });
        }

        if ($services !== []) {
            $query->whereExists(function ($q) use ($services) {
                $q->select(DB::raw(1))
                    ->from('erp_order_manual_services as s')
                    ->whereColumn('s.erp_order_id', 'erp_orders.id')
                    ->where('s.service_type', 'service')
                    ->whereIn('s.service_name', $services);
            });
        }
    }

    /**
     * @return array{total: int, completed: int, new_24h: int}
     */
    private function buildTotals(): array
    {
        $total = ErpOrder::query()->count();

        $completed = ErpOrder::query()
            ->whereExists(function ($q) {
                $q->select(DB::raw(1))
                    ->from('erp_order_status_tracks as t')
                    ->whereColumn('t.erp_order_id', 'erp_orders.id')
                    ->whereRaw("RIGHT(t.status, 10) = '_completed'");
            })
            ->count();

        $new24h = ErpOrder::query()
            ->whereRaw('LOWER(source_system) LIKE ?', ['%crm%'])
            ->where('created_at', '>=', now()->subDay())
            ->count();

        return [
            'total' => $total,
            'completed' => $completed,
            'new_24h' => $new24h,
        ];
    }

    /**
     * Global counts (ignore active search/filters) so filter dropdowns stay stable.
     *
     * @return array{statuses: array<string, int>, companies: array<string, int>, services: array<string, int>}
     */
    private function buildFilterOptionCounts(): array
    {
        $statuses = DB::table('erp_order_status_tracks as t')
            ->join('erp_orders as o', 'o.id', '=', 't.erp_order_id')
            ->whereNull('o.deleted_at')
            ->whereNotNull('t.status')
            ->where('t.status', '!=', '')
            ->select('t.status', DB::raw('COUNT(DISTINCT t.erp_order_id) as c'))
            ->groupBy('t.status')
            ->pluck('c', 't.status')
            ->map(fn ($c) => (int) $c)
            ->all();

        $companies = DB::table('erp_orders as o')
            ->join('companies as c', 'c.id', '=', 'o.company_id')
            ->whereNull('o.deleted_at')
            ->select('c.name', DB::raw('COUNT(*) as c'))
            ->groupBy('c.name')
            ->pluck('c', 'c.name')
            ->map(fn ($c) => (int) $c)
            ->all();

        $services = DB::table('erp_order_manual_services as s')
            ->join('erp_orders as o', 'o.id', '=', 's.erp_order_id')
            ->whereNull('o.deleted_at')
            ->where('s.service_type', 'service')
            ->whereNotNull('s.service_name')
            ->where('s.service_name', '!=', '')
            ->select('s.service_name', DB::raw('COUNT(DISTINCT s.erp_order_id) as c'))
            ->groupBy('s.service_name')
            ->pluck('c', 's.service_name')
            ->map(fn ($c) => (int) $c)
            ->all();

        return [
            'statuses' => $statuses,
            'companies' => $companies,
            'services' => $services,
        ];
    }

    /**
     * @return array<int, string>
     */
    private function stringArray(mixed $value): array
    {
        if (is_string($value)) {
            $value = $value === '' ? [] : explode(',', $value);
        }
        if (! is_array($value)) {
            return [];
        }

        return collect($value)
            ->map(fn ($item) => trim((string) $item))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
}
