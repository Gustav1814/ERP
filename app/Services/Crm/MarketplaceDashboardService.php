<?php

namespace App\Services\Crm;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class MarketplaceDashboardService
{
    private const ROW_QUEUE_LIMIT = 12;

    private const ORDER_QUEUE_LIMIT = 12;

    public function __construct(
        private readonly ErpOrderStatusService $statusService,
        private readonly MarketplaceDashboardClassifier $classifier,
    ) {}

    public function build(User $user): array
    {
        $now = now();
        $today = $now->toDateString();
        $orders = $this->loadOrderSnapshots();
        $orderServicesById = [];
        foreach ($orders as $order) {
            $orderServicesById[(int) $order['id']] = $order['services'];
        }

        $metrics = [
            'ready_to_push_orders' => 0,
            'pending_processing_rows' => 0,
            'processed_rows' => 0,
            'listed_rows' => 0,
            'sold_rows' => 0,
            'returns_rows' => 0,
            'returns_today' => 0,
            'pulled_rows' => 0,
        ];

        $rowQueues = array_fill_keys(MarketplaceDashboardClassifier::ROW_STAGES, []);
        $orderQueues = [
            'ready_to_push' => [],
            'pending_blocked' => [],
            'already_pushed' => [],
        ];
        $attentionRows = [];
        $recentActivity = [];

        foreach ($orders as $order) {
            $current = $order['current_statuses'];
            $services = $order['services'];
            $serializationServices = $order['serialization_services'];
            $summaryLocked = $order['summary_table_locked'];

            if (! $this->classifier->sortingComplete($current)) {
                continue;
            }

            $filteredStatuses = $this->statusService->filterInhouseTracksBySelectedServices(
                $current,
                $services,
                $serializationServices,
            );

            $marketplaceReady = $this->classifier->orderMarketplaceReady(
                $filteredStatuses,
                $services,
                $serializationServices,
                $summaryLocked,
            );
            $hasRowPush = (bool) ($order['has_row_push'] ?? false);
            $pushedAt = trim((string) ($order['marketplace_pushed_at'] ?? ''));

            if ($pushedAt !== '' || $hasRowPush) {
                if (count($orderQueues['already_pushed']) < self::ORDER_QUEUE_LIMIT) {
                    $orderQueues['already_pushed'][] = $this->compactOrderRow($order, [
                        'issue' => $hasRowPush && $pushedAt === '' ? 'Row pushes active' : 'Pushed',
                        'updated_at' => $pushedAt !== '' ? $pushedAt : ($order['latest_row_push_at'] ?? null),
                    ]);
                }
            } elseif ($marketplaceReady) {
                $metrics['ready_to_push_orders']++;
                if (count($orderQueues['ready_to_push']) < self::ORDER_QUEUE_LIMIT) {
                    $orderQueues['ready_to_push'][] = $this->compactOrderRow($order, [
                        'issue' => 'Ready to push',
                    ]);
                }
            } else {
                if (count($orderQueues['pending_blocked']) < self::ORDER_QUEUE_LIMIT) {
                    $orderQueues['pending_blocked'][] = $this->compactOrderRow($order, [
                        'issue' => 'Pending ITAD completion',
                    ]);
                }
            }
        }

        foreach ($this->loadSummaryRows() as $row) {
            $orderId = (int) ($row['erp_order_id'] ?? 0);
            $services = $orderServicesById[$orderId] ?? [];
            $stage = $this->classifier->classifyRowStage($row, $services);
            if ($stage === null) {
                continue;
            }

            $compact = $this->compactRowSummary($row, $stage);

            match ($stage) {
                'pending_processing' => $metrics['pending_processing_rows']++,
                'processed' => $metrics['processed_rows']++,
                'listed' => $metrics['listed_rows']++,
                'sold' => $metrics['sold_rows']++,
                'returns' => $metrics['returns_rows']++,
                'pulled' => $metrics['pulled_rows']++,
                default => null,
            };

            if ($stage === 'returns') {
                $returnedDate = trim((string) ($row['returned_date'] ?? ''));
                if ($returnedDate !== '' && str_starts_with($returnedDate, $today)) {
                    $metrics['returns_today']++;
                    if (count($attentionRows) < self::ROW_QUEUE_LIMIT) {
                        $attentionRows[] = [
                            ...$compact,
                            'issue' => 'Returned today',
                        ];
                    }
                }
            }

            if (count($rowQueues[$stage]) < self::ROW_QUEUE_LIMIT) {
                $rowQueues[$stage][] = $compact;
            }

            $activityAt = $this->rowActivityTimestamp($row);
            if ($activityAt !== '') {
                $recentActivity[] = [
                    ...$compact,
                    'activity_at' => $activityAt,
                    'activity_label' => $this->rowActivityLabel($row, $stage),
                ];
            }
        }

        usort(
            $recentActivity,
            fn (array $left, array $right) => strcmp((string) ($right['activity_at'] ?? ''), (string) ($left['activity_at'] ?? '')),
        );
        $recentActivity = array_slice($recentActivity, 0, 15);

        return [
            'generated_at' => $now->toIso8601String(),
            'metrics' => $metrics,
            'order_queues' => $orderQueues,
            'row_queues' => $rowQueues,
            'attention' => $attentionRows,
            'recent_activity' => $recentActivity,
        ];
    }

    /**
     * Lightweight rollup for admin dashboard (metrics only, no queue hydration).
     *
     * @return array{ready_to_push: int, pending_processing_rows: int, returns_today: int}
     */
    public function buildMetricsSummary(User $user): array
    {
        $payload = $this->build($user);
        $metrics = $payload['metrics'] ?? [];

        return [
            'ready_to_push' => (int) ($metrics['ready_to_push_orders'] ?? 0),
            'pending_processing_rows' => (int) ($metrics['pending_processing_rows'] ?? 0),
            'returns_today' => (int) ($metrics['returns_today'] ?? 0),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function loadSummaryRows(): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $rows = DB::table('erp_order_inventory_summary_rows as rows')
            ->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary'])
            ->whereNull('orders.deleted_at')
            ->select([
                'rows.id as row_id',
                'rows.erp_order_id',
                'rows.order_id as line_order_id',
                'rows.serial_number',
                'rows.device_type',
                'rows.inventory_type',
                'rows.data_classification',
                'rows.model_type',
                'rows.part_number',
                'rows.location',
                'rows.pk_status',
                'rows.marketplace_pushed_at',
                'rows.marketplace_processed_at',
                'rows.marketplace_listing_status',
                'rows.marketplace_listed_type',
                'rows.marketplace_listed_at',
                'rows.returned',
                'rows.returned_date',
                'rows.pulled',
                'orders.source_order_id',
                'orders.company_id',
                'companies.name as company_name',
            ])
            ->get();

        return $rows->map(function ($row) {
            $orderId = (int) $row->erp_order_id;

            return [
                'row_id' => (int) $row->row_id,
                'erp_order_id' => $orderId,
                'line_order_id' => trim((string) ($row->line_order_id ?? '')),
                'serial_number' => trim((string) ($row->serial_number ?? '')),
                'device_type' => trim((string) ($row->device_type ?? '')),
                'inventory_type' => trim((string) ($row->inventory_type ?? '')),
                'data_classification' => trim((string) ($row->data_classification ?? '')),
                'model_type' => trim((string) ($row->model_type ?? '')),
                'part_number' => trim((string) ($row->part_number ?? '')),
                'location' => trim((string) ($row->location ?? '')),
                'pk_status' => trim((string) ($row->pk_status ?? '')),
                'marketplace_pushed_at' => $row->marketplace_pushed_at,
                'marketplace_processed_at' => $row->marketplace_processed_at,
                'marketplace_listing_status' => trim((string) ($row->marketplace_listing_status ?? '')),
                'marketplace_listed_type' => trim((string) ($row->marketplace_listed_type ?? '')),
                'marketplace_listed_at' => $row->marketplace_listed_at,
                'returned' => $row->returned,
                'returned_date' => $row->returned_date,
                'pulled' => $row->pulled,
                'source_order_id' => trim((string) ($row->source_order_id ?? '')) ?: ('#'.$orderId),
                'company_id' => $row->company_id ? (int) $row->company_id : null,
                'company_name' => trim((string) ($row->company_name ?? '')) ?: 'Unassigned company',
            ];
        })->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function loadOrderSnapshots(): array
    {
        $orderRows = DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->join('erp_order_status_tracks as serialization_track', function ($join): void {
                $join->on('serialization_track.erp_order_id', '=', 'orders.id')
                    ->where('serialization_track.track', '=', ErpOrderStatusService::TRACK_SERIALIZATION)
                    ->where('serialization_track.status', '=', 'serialization_completed');
            })
            ->whereNull('orders.deleted_at')
            ->select([
                'orders.id',
                'orders.source_order_id',
                'orders.title',
                'orders.company_id',
                'orders.marketplace_pushed_at',
                'companies.name as company_name',
            ])
            ->get();

        if ($orderRows->isEmpty()) {
            return [];
        }

        $orderIds = $orderRows->pluck('id')->map(fn ($id) => (int) $id)->all();

        $statusRows = DB::table('erp_order_status_tracks')
            ->whereIn('erp_order_id', $orderIds)
            ->get()
            ->groupBy('erp_order_id');

        $flatRows = DB::table('erp_order_flat_payloads')
            ->whereIn('erp_order_id', $orderIds)
            ->get()
            ->keyBy('erp_order_id');

        $manualServices = DB::table('erp_order_manual_services')
            ->whereIn('erp_order_id', $orderIds)
            ->orderBy('position')
            ->get()
            ->groupBy('erp_order_id');

        $inventoryRows = DB::table('erp_order_inventory_details')
            ->whereIn('erp_order_id', $orderIds)
            ->get()
            ->keyBy('erp_order_id');

        $rowPushStats = DB::table('erp_order_inventory_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->whereNotNull('marketplace_pushed_at')
            ->selectRaw('erp_order_id, COUNT(*) as pushed_rows, MAX(marketplace_pushed_at) as latest_row_push_at')
            ->groupBy('erp_order_id')
            ->get()
            ->keyBy('erp_order_id');

        $snapshots = [];
        foreach ($orderRows as $row) {
            $orderId = (int) $row->id;
            $flat = $flatRows->get($orderId);
            $manual = $manualServices->get($orderId, collect());
            $inventory = $inventoryRows->get($orderId);
            $pushStats = $rowPushStats->get($orderId);

            $services = $this->linesFromText($flat?->manual_services_text)
                ?: $manual->where('service_type', 'service')->pluck('service_name')->values()->all();
            $serializationServices = $this->linesFromText($flat?->manual_serialization_services_text)
                ?: $manual->where('service_type', 'serialization_service')->pluck('service_name')->values()->all();

            $currentStatuses = [];
            foreach ($statusRows->get($orderId, collect()) as $trackRow) {
                $track = (string) $trackRow->track;
                if ($trackRow->status !== null && $trackRow->status !== '') {
                    $currentStatuses[$track] = (string) $trackRow->status;
                }
            }

            $summaryLayout = trim((string) ($inventory?->summary_layout ?? ''));
            $summaryTableLocked = trim((string) ($inventory?->summary_table_locked_at ?? '')) !== '';

            $snapshots[] = [
                'id' => $orderId,
                'source_order_id' => trim((string) ($row->source_order_id ?? '')) ?: ('#'.$orderId),
                'title' => trim((string) ($row->title ?? '')),
                'company_id' => $row->company_id ? (int) $row->company_id : null,
                'company_name' => trim((string) ($row->company_name ?? '')) ?: 'Unassigned company',
                'marketplace_pushed_at' => $row->marketplace_pushed_at,
                'has_row_push' => ((int) ($pushStats?->pushed_rows ?? 0)) > 0,
                'latest_row_push_at' => $pushStats?->latest_row_push_at,
                'services' => $services,
                'serialization_services' => $serializationServices,
                'current_statuses' => $currentStatuses,
                'summary_table_locked' => $summaryTableLocked,
                'summary_layout' => $summaryLayout,
            ];
        }

        return $snapshots;
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array<string, mixed>
     */
    private function compactRowSummary(array $row, string $stage): array
    {
        return array_filter([
            'row_id' => $row['row_id'] ?? null,
            'order_id' => $row['erp_order_id'] ?? null,
            'source_order_id' => $row['source_order_id'] ?? null,
            'company_id' => $row['company_id'] ?? null,
            'company_name' => $row['company_name'] ?? null,
            'line_order_id' => $row['line_order_id'] ?? null,
            'serial_number' => $row['serial_number'] ?? null,
            'device_type' => $row['device_type'] ?: ($row['inventory_type'] ?? null),
            'model_type' => $row['model_type'] ?? null,
            'stage' => $stage,
            'pk_status' => $row['pk_status'] ?? null,
            'marketplace_listing_status' => $row['marketplace_listing_status'] ?? null,
            'marketplace_pushed_at' => $row['marketplace_pushed_at'] ?? null,
            'marketplace_processed_at' => $row['marketplace_processed_at'] ?? null,
            'returned_date' => $row['returned_date'] ?? null,
        ], fn ($value) => $value !== null && $value !== '');
    }

    /**
     * @param  array<string, mixed>  $order
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function compactOrderRow(array $order, array $extra = []): array
    {
        return array_filter([
            'order_id' => $order['id'],
            'source_order_id' => $order['source_order_id'],
            'company_id' => $order['company_id'],
            'company_name' => $order['company_name'],
            ...$extra,
        ], fn ($value) => $value !== null && $value !== '');
    }

    /**
     * @return list<string>
     */
    private function linesFromText(?string $text): array
    {
        if ($text === null || trim($text) === '') {
            return [];
        }

        return array_values(array_filter(array_map('trim', preg_split('/\r\n|\r|\n/', $text) ?: [])));
    }

    /** @param  array<string, mixed>  $row */
    private function rowActivityTimestamp(array $row): string
    {
        $candidates = [
            $row['returned_date'] ?? null,
            $row['marketplace_listed_at'] ?? null,
            $row['marketplace_processed_at'] ?? null,
            $row['marketplace_pushed_at'] ?? null,
        ];

        $best = '';
        foreach ($candidates as $candidate) {
            $value = trim((string) ($candidate ?? ''));
            if ($value === '') {
                continue;
            }
            if ($best === '' || strcmp($value, $best) > 0) {
                $best = $value;
            }
        }

        return $best;
    }

    private function rowActivityLabel(array $row, string $stage): string
    {
        return match ($stage) {
            'returns' => 'Return recorded',
            'sold' => 'Sold',
            'listed' => 'Listed',
            'processed' => 'Processed',
            'pending_processing' => 'Pending processing',
            'pulled' => 'Pulled',
            default => 'Marketplace update',
        };
    }
}
