<?php

namespace App\Services\Crm;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ExecutiveReportDataQueries
{
    /**
     * @return array{0: Carbon, 1: Carbon, 2: string}
     */
    public function dateRange(string $period, ?string $from, ?string $to): array
    {
        $now = now();
        $label = strtolower($period) === 'weekly' ? 'Weekly' : 'Monthly';
        $start = $label === 'Weekly' ? $now->copy()->startOfWeek() : $now->copy()->startOfMonth();
        $end = $label === 'Weekly' ? $now->copy()->endOfWeek() : $now->copy()->endOfMonth();

        if ($from && trim($from) !== '') {
            $start = Carbon::parse($from)->startOfDay();
        }
        if ($to && trim($to) !== '') {
            $end = Carbon::parse($to)->endOfDay();
        }

        return [$start, $end, $label];
    }

    /**
     * @return array{start: Carbon, end: Carbon}
     */
    public function priorPeriod(Carbon $start, Carbon $end): array
    {
        $days = max(1, $start->copy()->startOfDay()->diffInDays($end->copy()->startOfDay()) + 1);
        $priorEnd = $start->copy()->subDay()->endOfDay();
        $priorStart = $priorEnd->copy()->subDays($days - 1)->startOfDay();

        return ['start' => $priorStart, 'end' => $priorEnd];
    }

    /**
     * @return array<string, int>
     */
    public function summary(Carbon $start, Carbon $end): array
    {
        return [
            'new_orders' => $this->countBetween('erp_orders', 'created_at', $start, $end, true),
            'updated_orders' => $this->countBetween('erp_orders', 'updated_at', $start, $end, true),
            'workflow_events' => $this->workflowEventCount($start, $end),
            'device_rows' => $this->countBetween('erp_order_inventory_summary_rows', 'created_at', $start, $end),
            'uninspected_units' => $this->uninspectedUnits(),
            'marketplace_pushed_rows' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_pushed_at', $start, $end),
            'marketplace_processed_rows' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_processed_at', $start, $end),
            'marketplace_listed_rows' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_listed_at', $start, $end),
            'returned_rows' => $this->countBetween('erp_order_inventory_summary_rows', 'returned_date', $start, $end),
        ];
    }

    public function countBetween(string $table, string $column, Carbon $start, Carbon $end, bool $softDeletes = false): int
    {
        if (! Schema::hasTable($table) || ! Schema::hasColumn($table, $column)) {
            return 0;
        }

        $query = DB::table($table)->whereBetween($column, [$start, $end]);
        if ($softDeletes && Schema::hasColumn($table, 'deleted_at')) {
            $query->whereNull('deleted_at');
        }

        return (int) $query->count();
    }

    public function workflowEventCount(Carbon $start, Carbon $end): int
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return 0;
        }

        return (int) DB::table('erp_order_status_tracks')
            ->whereBetween(DB::raw('COALESCE(updated_at_from_payload, updated_at)'), [$start, $end])
            ->count();
    }

    public function uninspectedUnits(): int
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return 0;
        }

        return (int) DB::table('erp_order_inventory_summary_rows')
            ->whereRaw("LOWER(COALESCE(NULLIF(TRIM(device_type), ''), NULLIF(TRIM(inventory_type), ''))) = ?", ['laptop'])
            ->where(fn ($q) => $q->whereNull('next_step')->orWhereRaw("TRIM(next_step) = ''"))
            ->count();
    }

    /**
     * @return array<int, array{workflow: string, status: string, total: int, track: string}>
     */
    public function workflowRows(Carbon $start, Carbon $end): array
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        return DB::table('erp_order_status_tracks')
            ->whereBetween(DB::raw('COALESCE(updated_at_from_payload, updated_at)'), [$start, $end])
            ->selectRaw('track, status, COUNT(*) as total')
            ->groupBy('track', 'status')
            ->orderBy('track')
            ->orderByDesc('total')
            ->limit(50)
            ->get()
            ->map(fn ($row) => [
                'track' => (string) $row->track,
                'workflow' => $this->label((string) $row->track),
                'status' => $this->label((string) $row->status),
                'total' => (int) $row->total,
            ])
            ->all();
    }

    /**
     * @return array<int, array{stage: string, total: int}>
     */
    public function marketplacePeriodActivity(Carbon $start, Carbon $end): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        return [
            ['stage' => 'Pending Processing', 'total' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_pushed_at', $start, $end)],
            ['stage' => 'Processed', 'total' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_processed_at', $start, $end)],
            ['stage' => 'Listed', 'total' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_listed_at', $start, $end)],
            ['stage' => 'Returns', 'total' => $this->countBetween('erp_order_inventory_summary_rows', 'returned_date', $start, $end)],
        ];
    }

    /**
     * @return array<int, array<string, int|string>>
     */
    public function dailyTrend(Carbon $start, Carbon $end): array
    {
        $days = [];
        for ($cursor = $start->copy()->startOfDay(); $cursor->lte($end); $cursor->addDay()) {
            $dayStart = $cursor->copy()->startOfDay();
            $dayEnd = $cursor->copy()->endOfDay();
            $days[] = [
                'date' => $cursor->toDateString(),
                'new_orders' => $this->countBetween('erp_orders', 'created_at', $dayStart, $dayEnd, true),
                'workflow_events' => $this->workflowEventCount($dayStart, $dayEnd),
                'marketplace_processed' => $this->countBetween('erp_order_inventory_summary_rows', 'marketplace_processed_at', $dayStart, $dayEnd),
            ];
        }

        return $days;
    }

    /**
     * @param list<string> $tracks
     * @return array<int, array{workflow: string, status: string, events: int, orders: int, latest: string}>
     */
    public function workflowRowsForTracks(Carbon $start, Carbon $end, array $tracks): array
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        $activity = 'COALESCE(updated_at_from_payload, updated_at)';

        return DB::table('erp_order_status_tracks')
            ->whereIn('track', $tracks)
            ->whereBetween(DB::raw($activity), [$start, $end])
            ->selectRaw('track, status, COUNT(*) as events, COUNT(DISTINCT erp_order_id) as orders, MAX('.$activity.') as latest')
            ->groupBy('track', 'status')
            ->orderBy('track')
            ->orderByDesc('events')
            ->get()
            ->map(fn ($row) => [
                'workflow' => $this->label((string) $row->track),
                'status' => $this->label((string) $row->status),
                'events' => (int) $row->events,
                'orders' => (int) $row->orders,
                'latest' => $this->dateOnly($row->latest),
            ])
            ->all();
    }

    /**
     * @return array<int, array{stage: string, rows: int}>
     */
    public function marketplaceCurrentStages(): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $base = DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->whereNull('orders.deleted_at')
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary']);

        $notReturned = fn ($query) => $query->where(fn ($q) => Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')
            ? $q->whereNull('rows.returned')->orWhere('rows.returned', 0)->orWhere('rows.returned', '0')
            : $q);

        return [
            [
                'stage' => 'Pending Processing',
                'rows' => (int) (clone $base)
                    ->whereNotNull('rows.marketplace_pushed_at')
                    ->whereNull('rows.marketplace_processed_at')
                    ->where($notReturned)
                    ->count(),
            ],
            [
                'stage' => 'Processed',
                'rows' => (int) (clone $base)
                    ->whereNotNull('rows.marketplace_processed_at')
                    ->where(fn ($q) => $q->whereNull('rows.marketplace_listing_status')->orWhereRaw('LOWER(rows.marketplace_listing_status) NOT IN (?, ?, ?)', ['active listing', 'listing active', 'sold']))
                    ->where($notReturned)
                    ->count(),
            ],
            [
                'stage' => 'Listed',
                'rows' => (int) (clone $base)
                    ->whereNotNull('rows.marketplace_processed_at')
                    ->whereRaw('LOWER(rows.marketplace_listing_status) IN (?, ?)', ['active listing', 'listing active'])
                    ->where($notReturned)
                    ->count(),
            ],
            [
                'stage' => 'Sold',
                'rows' => (int) (clone $base)->whereRaw('LOWER(rows.marketplace_listing_status) = ?', ['sold'])->count(),
            ],
            [
                'stage' => 'Returns',
                'rows' => Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')
                    ? (int) (clone $base)->where('rows.returned', 1)->count()
                    : 0,
            ],
        ];
    }

    /**
     * @return array<int, array{company: string, orders: int}>
     */
    public function topCompanies(Carbon $start, Carbon $end, int $limit = 10): array
    {
        if (! Schema::hasTable('erp_orders')) {
            return [];
        }

        return DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->whereBetween('orders.created_at', [$start, $end])
            ->selectRaw("COALESCE(companies.name, 'Unassigned') as company, COUNT(*) as orders")
            ->groupBy('company')
            ->orderByDesc('orders')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => ['company' => (string) $row->company, 'orders' => (int) $row->orders])
            ->all();
    }

    /**
     * @return array<int, array{company: string, units: int}>
     */
    public function uninspectedByCompany(int $limit = 10): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        return DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('companies', 'companies.id', '=', 'rows.company_id')
            ->whereRaw("LOWER(COALESCE(NULLIF(TRIM(rows.device_type), ''), NULLIF(TRIM(rows.inventory_type), ''))) = ?", ['laptop'])
            ->where(fn ($q) => $q->whereNull('rows.next_step')->orWhereRaw("TRIM(rows.next_step) = ''"))
            ->selectRaw("COALESCE(companies.name, 'Unassigned') as company, COUNT(*) as units")
            ->groupBy('company')
            ->orderByDesc('units')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => ['company' => (string) $row->company, 'units' => (int) $row->units])
            ->all();
    }

    /**
     * @return array<int, array{worker: string, workflow_events: int, latest_activity: string}>
     */
    public function workerActivity(Carbon $start, Carbon $end, int $limit = 15): array
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        $activity = 'COALESCE(updated_at_from_payload, updated_at)';

        return DB::table('erp_order_status_tracks')
            ->whereBetween(DB::raw($activity), [$start, $end])
            ->selectRaw("COALESCE(NULLIF(TRIM(updated_by_name), ''), NULLIF(TRIM(updated_by_email), ''), 'Unassigned') as worker, COUNT(*) as workflow_events, MAX({$activity}) as latest_activity")
            ->groupBy('worker')
            ->orderByDesc('workflow_events')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'worker' => (string) $row->worker,
                'workflow_events' => (int) $row->workflow_events,
                'latest_activity' => $this->dateOnly($row->latest_activity),
            ])
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function recentOrders(Carbon $start, Carbon $end, int $limit = 15): array
    {
        if (! Schema::hasTable('erp_orders')) {
            return [];
        }

        return DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->whereBetween('orders.created_at', [$start, $end])
            ->select(['orders.source_order_id', 'orders.title', 'orders.created_at', 'orders.pickup_date', 'companies.name as company'])
            ->orderByDesc('orders.created_at')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'order' => (string) ($row->source_order_id ?? ''),
                'company' => (string) ($row->company ?? 'Unassigned'),
                'title' => (string) ($row->title ?? ''),
                'created' => $this->dateOnly($row->created_at),
                'pickup' => $this->dateOnly($row->pickup_date),
            ])
            ->all();
    }

    /**
     * @return array<int, array{label: string, rows: int}>
     */
    public function deviceBreakdown(string $column, string $fallback, int $limit = 15): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows') || ! Schema::hasColumn('erp_order_inventory_summary_rows', $column)) {
            return [];
        }

        return DB::table('erp_order_inventory_summary_rows')
            ->selectRaw("COALESCE(NULLIF(TRIM({$column}), ''), ?) as label, COUNT(*) as total_rows", [$fallback.' Unassigned'])
            ->groupBy('label')
            ->orderByDesc('total_rows')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => ['label' => (string) $row->label, 'rows' => (int) $row->total_rows])
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function recentWorkflowEvents(Carbon $start, Carbon $end, int $limit = 30): array
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        $activity = 'COALESCE(tracks.updated_at_from_payload, tracks.updated_at)';

        return DB::table('erp_order_status_tracks as tracks')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'tracks.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereBetween(DB::raw($activity), [$start, $end])
            ->selectRaw("orders.source_order_id as order_no, COALESCE(companies.name, 'Unassigned') as company, tracks.track, tracks.status, COALESCE(NULLIF(TRIM(tracks.updated_by_name), ''), NULLIF(TRIM(tracks.updated_by_email), ''), 'Unassigned') as worker, {$activity} as activity_at")
            ->orderByDesc('activity_at')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'date' => $this->dateOnly($row->activity_at),
                'order' => (string) ($row->order_no ?? ''),
                'company' => (string) $row->company,
                'workflow' => $this->label((string) $row->track),
                'status' => $this->label((string) $row->status),
                'worker' => (string) $row->worker,
            ])
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function recentMarketplaceRows(Carbon $start, Carbon $end, int $limit = 30): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $activity = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned_date')
            ? 'COALESCE(rows.returned_date, rows.marketplace_listed_at, rows.marketplace_processed_at, rows.marketplace_pushed_at)'
            : 'COALESCE(rows.marketplace_listed_at, rows.marketplace_processed_at, rows.marketplace_pushed_at)';

        return DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'rows.company_id')
            ->whereBetween(DB::raw($activity), [$start, $end])
            ->selectRaw("{$activity} as activity_at, rows.source_order_id, COALESCE(companies.name, 'Unassigned') as company, rows.device_type, rows.serial_number, rows.pk_status, rows.marketplace_listing_status, rows.marketplace_processed_by")
            ->orderByDesc('activity_at')
            ->limit($limit)
            ->get()
            ->map(fn ($row) => [
                'date' => $this->dateOnly($row->activity_at),
                'order' => (string) ($row->source_order_id ?? ''),
                'company' => (string) $row->company,
                'device' => trim(((string) ($row->device_type ?? '')).' '.((string) ($row->serial_number ?? ''))),
                'pk_status' => (string) ($row->pk_status ?? ''),
                'listing_status' => (string) ($row->marketplace_listing_status ?? ''),
                'worker' => (string) ($row->marketplace_processed_by ?? ''),
            ])
            ->all();
    }

    /**
     * @return array<int, array{phase: string, total: int}>
     */
    public function workflowMixByPhase(Carbon $start, Carbon $end): array
    {
        $inboundTracks = ['scheduled', 'serialization'];
        $itadTracks = ['itad_serialization', 'data_wipe', 'physical_destruction', 'buyback'];

        $inbound = $this->sumWorkflowEventsForTracks($start, $end, $inboundTracks);
        $itad = $this->sumWorkflowEventsForTracks($start, $end, $itadTracks);

        return [
            ['phase' => 'Inbound Asset Processing', 'total' => $inbound],
            ['phase' => 'ITAD', 'total' => $itad],
        ];
    }

    /**
     * @param list<string> $tracks
     */
    private function sumWorkflowEventsForTracks(Carbon $start, Carbon $end, array $tracks): int
    {
        if (! Schema::hasTable('erp_order_status_tracks')) {
            return 0;
        }

        return (int) DB::table('erp_order_status_tracks')
            ->whereIn('track', $tracks)
            ->whereBetween(DB::raw('COALESCE(updated_at_from_payload, updated_at)'), [$start, $end])
            ->count();
    }

    public function label(string $value): string
    {
        return str($value)->replace('_', ' ')->title()->toString();
    }

    public function dateOnly(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        try {
            return Carbon::parse($value)->toDateString();
        } catch (\Throwable) {
            $raw = (string) $value;

            return preg_match('/^\d{4}-\d{2}-\d{2}/', $raw) ? substr($raw, 0, 10) : '';
        }
    }
}
