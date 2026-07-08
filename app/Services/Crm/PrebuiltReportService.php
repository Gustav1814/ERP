<?php

namespace App\Services\Crm;

use App\Support\MarketplaceListingStatus;
use App\Support\MarketplacePkStatus;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PrebuiltReportService
{
    private const MARKETPLACE_ACTIVITY_ACTIONS = [
        'order.marketplace_summary_row_pushed',
        'order.marketplace_summary_row_processed',
        'order.marketplace_summary_row_pulled',
        'order.marketplace_summary_row_lost',
        'order.marketplace_summary_row_unlisted',
        'order.marketplace_summary_row_updated',
        'order.returns_summary_row_updated',
        'order.returns_summary_row_returned_to_processed',
    ];

    private const TRACK_LABELS = [
        'scheduled' => 'Dock workflow',
        'serialization' => 'Inbound asset processing',
        'itad_serialization' => 'ITAD serialization',
        'data_wipe' => 'Data wipe',
        'physical_destruction' => 'Physical destruction',
        'buyback' => 'Buyback',
    ];

    private const JOURNEY_PHASE_ORDER = 10;

    private const JOURNEY_PHASE_INBOUND = 20;

    private const JOURNEY_PHASE_ITAD = 30;

    private const JOURNEY_PHASE_MARKETPLACE = 40;

    private const TRACK_JOURNEY_PHASE = [
        'scheduled' => self::JOURNEY_PHASE_INBOUND,
        'serialization' => self::JOURNEY_PHASE_INBOUND,
        'itad_serialization' => self::JOURNEY_PHASE_ITAD,
        'data_wipe' => self::JOURNEY_PHASE_ITAD,
        'physical_destruction' => self::JOURNEY_PHASE_ITAD,
        'buyback' => self::JOURNEY_PHASE_ITAD,
    ];

    private const TRACK_JOURNEY_SORT = [
        'scheduled' => 10,
        'serialization' => 20,
        'itad_serialization' => 10,
        'data_wipe' => 20,
        'physical_destruction' => 30,
        'buyback' => 40,
    ];

    private const MARKETPLACE_JOURNEY_SORT = [
        'Pending Processing' => 10,
        'Processed' => 20,
        'Listed' => 30,
        'Sold' => 40,
        'Returns' => 50,
    ];

    /**
     * @return array<int, array<string, mixed>>
     */
    public function records(string $preset, ?string $from = null, ?string $to = null, string $itadStage = 'all'): array
    {
        if (str_starts_with($preset, 'devices_')) {
            return $this->deviceRecords($preset, $from, $to);
        }

        if (str_starts_with($preset, 'marketplace_')) {
            return $this->marketplaceRowRecords($preset, $from, $to);
        }

        if (str_ends_with($preset, '_devices') && (str_starts_with($preset, 'inbound_') || str_starts_with($preset, 'itad_'))) {
            $workflowPreset = substr($preset, 0, -strlen('_devices'));

            return $this->workflowDeviceRecords($workflowPreset, $from, $to);
        }

        return $this->workflowEventRecords($preset, $from, $to, $itadStage);
    }

    /**
     * @return array{order: array<string, mixed>|null, events: array<int, array<string, mixed>>, devices?: array<int, array<string, mixed>>}
     */
    public function orderJourney(int $orderId): array
    {
        if (! Schema::hasTable('erp_orders')) {
            return ['order' => null, 'events' => [], 'devices' => []];
        }

        $order = DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->where('orders.id', $orderId)
            ->whereNull('orders.deleted_at')
            ->select([
                'orders.id',
                'orders.source_order_id',
                'orders.title',
                'orders.pickup_date',
                'orders.created_at',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->first();

        if (! $order) {
            return ['order' => null, 'events' => [], 'devices' => []];
        }

        $events = [
            $this->journeyEvent('Order created', 'Order', 'Created', $order->created_at, '', [
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'journey_phase' => self::JOURNEY_PHASE_ORDER,
                'journey_sort' => 0,
            ]),
        ];

        if ($order->pickup_date) {
            $events[] = $this->journeyEvent('Pickup scheduled', 'Inbound Asset Processing', 'Pickup date', $order->pickup_date, '', [
                'journey_phase' => self::JOURNEY_PHASE_INBOUND,
                'journey_sort' => 5,
            ]);
        }

        if (Schema::hasTable('erp_order_status_tracks')) {
            $tracks = DB::table('erp_order_status_tracks')
                ->where('erp_order_id', $orderId)
                ->where(fn ($q) => $q->whereNotNull('status')->orWhereNotNull('updated_at_from_payload'))
                ->select(['track', 'status', 'updated_at_from_payload', 'updated_at', 'updated_by_name', 'updated_by_email'])
                ->get();

            foreach ($tracks as $track) {
                $trackKey = (string) $track->track;
                $events[] = $this->journeyEvent(
                    self::TRACK_LABELS[$trackKey] ?? $this->statusLabel($trackKey),
                    $this->journeyWorkflowLabel($trackKey),
                    $this->statusLabel($track->status),
                    $track->updated_at_from_payload ?: $track->updated_at,
                    (string) ($track->updated_by_name ?: $track->updated_by_email ?: ''),
                    [
                        'journey_phase' => self::TRACK_JOURNEY_PHASE[$trackKey] ?? 99,
                        'journey_sort' => self::TRACK_JOURNEY_SORT[$trackKey] ?? 99,
                    ],
                );
            }
        }

        foreach ($this->marketplaceJourneyEvents($orderId) as $event) {
            $events[] = $event;
        }

        $events = $this->sortJourneyEvents($events);

        return [
            'order' => [
                'id' => (int) $order->id,
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'title' => (string) ($order->title ?? ''),
                'company_id' => (int) ($order->company_id ?? 0),
                'company_name' => (string) ($order->company_name ?? ''),
            ],
            'events' => array_values($events),
            'devices' => $this->orderJourneyDevices($orderId, $order),
        ];
    }

    /**
     * @return array{id: int, source_order_id: string, company_name: string}|null
     */
    public function resolveOrder(string $query): ?array
    {
        $normalized = trim($query);
        if ($normalized === '' || ! Schema::hasTable('erp_orders')) {
            return null;
        }

        $normalized = ltrim($normalized, '#');

        $builder = DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->select([
                'orders.id',
                'orders.source_order_id',
                'companies.name as company_name',
            ]);

        if (ctype_digit($normalized)) {
            $builder->where('orders.id', (int) $normalized);
        } else {
            $builder->whereRaw('LOWER(orders.source_order_id) = ?', [strtolower($normalized)]);
        }

        $order = $builder->first();
        if (! $order && Schema::hasTable('erp_order_inventory_summary_rows')) {
            $lookup = strtolower($normalized);
            $order = DB::table('erp_order_inventory_summary_rows as rows')
                ->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
                ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
                ->whereNull('orders.deleted_at')
                ->where(function ($query) use ($lookup): void {
                    $query->whereRaw('LOWER(rows.order_id) = ?', [$lookup])
                        ->orWhereRaw('LOWER(rows.serial_number) = ?', [$lookup])
                        ->orWhereRaw('LOWER(rows.source_order_id) = ?', [$lookup]);
                })
                ->select([
                    'orders.id',
                    'orders.source_order_id',
                    'companies.name as company_name',
                ])
                ->orderByDesc('rows.updated_at')
                ->first();
        }

        if (! $order) {
            return null;
        }

        return [
            'id' => (int) $order->id,
            'source_order_id' => (string) ($order->source_order_id ?? ''),
            'company_name' => (string) ($order->company_name ?? ''),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function workflowEventRecords(string $preset, ?string $from, ?string $to, string $itadStage): array
    {
        if (! Schema::hasTable('erp_order_status_tracks') || ! Schema::hasTable('erp_orders')) {
            return [];
        }

        $activityExpression = 'COALESCE(tracks.updated_at_from_payload, tracks.updated_at)';
        $query = DB::table('erp_order_status_tracks as tracks')
            ->join('erp_orders as orders', 'orders.id', '=', 'tracks.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->where(function ($inner): void {
                $inner->whereNotNull('tracks.status')
                    ->orWhereNotNull('tracks.updated_at_from_payload');
            });

        $this->applyWorkflowPresetFilter($query, $preset, $itadStage);
        $dateColumn = $this->isInboundWorkflowPreset($preset) ? 'orders.pickup_date' : $activityExpression;
        $this->applyDateRange($query, $dateColumn, $from, $to);

        return $query
            ->select([
                'tracks.track',
                'tracks.status',
                'tracks.updated_by_name',
                'tracks.updated_by_email',
                'orders.id as order_id',
                'orders.source_order_id',
                'orders.title',
                'orders.pickup_date',
                'orders.created_at as order_created_at',
                'orders.updated_at as order_updated_at',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->selectRaw($activityExpression.' as activity_at')
            ->orderByDesc('activity_at')
            ->limit(5000)
            ->get()
            ->map(fn ($row) => [
                '__dataset' => 'workflow_events',
                '__company_id' => (int) ($row->company_id ?? 0),
                '__order_id' => (int) $row->order_id,
                '__device_count' => 0,
                '__rough_quantity' => 0,
                'company_id' => (int) ($row->company_id ?? 0),
                'company_name' => (string) ($row->company_name ?? ''),
                'order_internal_id' => (int) $row->order_id,
                'source_order_id' => (string) ($row->source_order_id ?? ''),
                'title' => (string) ($row->title ?? ''),
                'pickup_date' => $this->dateOnly($row->pickup_date),
                'created_at' => $this->dateTime($row->order_created_at),
                'created_date' => $this->dateOnly($row->order_created_at),
                'updated_at' => $this->dateTime($row->order_updated_at),
                'updated_date' => $this->dateOnly($row->order_updated_at),
                'workflow_track' => (string) $row->track,
                'workflow_track_label' => self::TRACK_LABELS[(string) $row->track] ?? $this->statusLabel($row->track),
                'workflow_status' => $this->statusLabel($row->status),
                'workflow_activity_at' => $this->dateTime($row->activity_at),
                'workflow_activity_date' => $this->dateOnly($row->activity_at),
                'workflow_activity_month' => $this->monthOnly($row->activity_at),
                'workflow_actor' => (string) ($row->updated_by_name ?: $row->updated_by_email ?: ''),
                'workflow_actor_email' => (string) ($row->updated_by_email ?? ''),
            ])
            ->all();
    }

    private function applyWorkflowPresetFilter($query, string $preset, string $itadStage): void
    {
        $tracks = match ($preset) {
            'inbound_all' => ['scheduled', 'serialization'],
            'inbound_dock_received' => ['scheduled'],
            'inbound_pending_processing',
            'inbound_sorting_in_progress',
            'inbound_sorting_complete' => ['serialization'],
            'itad_all' => ['itad_serialization', 'data_wipe', 'physical_destruction', 'buyback'],
            'itad_serialization' => ['itad_serialization'],
            'itad_data_wipe' => ['data_wipe'],
            'itad_physical_destruction' => ['physical_destruction'],
            'itad_buyback' => ['buyback'],
            default => [],
        };

        if ($tracks !== []) {
            $query->whereIn('tracks.track', $tracks);
        }

        $status = match ($preset) {
            'inbound_dock_received' => 'scheduled',
            'inbound_pending_processing' => 'serialization_pending',
            'inbound_sorting_in_progress' => 'serialization_in_progress',
            'inbound_sorting_complete' => 'serialization_completed',
            default => null,
        };

        if ($status !== null) {
            $query->where('tracks.status', $status);
        }

        if (! str_starts_with($preset, 'itad_') || $preset === 'itad_all' || $itadStage === 'all') {
            return;
        }

        $prefix = match ($preset) {
            'itad_serialization' => 'itad_serialization',
            'itad_data_wipe' => 'data_wipe',
            'itad_physical_destruction' => 'physical_destruction',
            'itad_buyback' => 'buyback',
            default => null,
        };

        if ($prefix === null) {
            return;
        }

        if ($itadStage === 'pending') {
            $query->whereIn('tracks.status', [$prefix.'_scheduled', $prefix.'_pending']);
            return;
        }

        $query->where('tracks.status', $prefix.'_'.($itadStage === 'in_progress' ? 'in_progress' : 'completed'));
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function marketplaceRowRecords(string $preset, ?string $from, ?string $to): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $hasReturned = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned');
        $hasReturnedDate = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned_date');
        $activityExpression = $this->marketplaceActivityExpression($preset, $hasReturnedDate);

        $query = DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'rows.company_id')
            ->whereNull('orders.deleted_at')
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary']);

        $this->applyMarketplaceStageFilter($query, $preset, $hasReturned);
        $this->applyDateRange($query, $activityExpression, $from, $to);

        return $query
            ->select([
                'rows.id',
                'rows.erp_order_id',
                'rows.source_order_id',
                'rows.inventory_type',
                'rows.inventory_number',
                'rows.order_id as device_order_id',
                'rows.part_number',
                'rows.device_type',
                'rows.serial_number',
                'rows.model_type',
                'rows.processor',
                'rows.ram',
                'rows.storage',
                'rows.os',
                'rows.cosmetic_condition_grade',
                'rows.next_step',
                'rows.pk_status',
                'rows.pk_date',
                'rows.asin',
                'rows.marketplace_pushed_at',
                'rows.marketplace_pushed_by',
                'rows.marketplace_processed_at',
                'rows.marketplace_processed_by',
                'rows.marketplace_listing_status',
                'rows.marketplace_listed_type',
                'rows.marketplace_listed_at',
                'orders.created_at',
                'orders.updated_at',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->when($hasReturned, fn ($q) => $q->addSelect('rows.returned'), fn ($q) => $q->selectRaw('0 as returned'))
            ->when($hasReturnedDate, fn ($q) => $q->addSelect('rows.returned_date'), fn ($q) => $q->selectRaw('NULL as returned_date'))
            ->selectRaw($activityExpression.' as marketplace_activity_at')
            ->orderByRaw($activityExpression.' desc')
            ->orderByDesc('rows.id')
            ->limit(5000)
            ->get()
            ->map(function ($row) {
                $stage = $this->marketplaceStage([
                    'marketplace_pushed_at' => $row->marketplace_pushed_at,
                    'marketplace_processed_at' => $row->marketplace_processed_at,
                    'marketplace_listing_status' => $row->marketplace_listing_status,
                    'pk_status' => $row->pk_status,
                    'returned' => $row->returned,
                ]);
                $actor = $stage === 'Pending Processing'
                    ? (string) ($row->marketplace_pushed_by ?? '')
                    : (string) ($row->marketplace_processed_by ?? '');

                return [
                '__dataset' => 'devices',
                '__company_id' => (int) ($row->company_id ?? 0),
                '__order_id' => (int) ($row->erp_order_id ?? 0),
                '__device_count' => 1,
                '__rough_quantity' => 0,
                'company_id' => (int) ($row->company_id ?? 0),
                'company_name' => (string) ($row->company_name ?? ''),
                'order_internal_id' => (int) ($row->erp_order_id ?? 0),
                'source_order_id' => (string) ($row->source_order_id ?? ''),
                'inventory_type' => (string) ($row->inventory_type ?? ''),
                'inventory_number' => (string) ($row->inventory_number ?? ''),
                'device_order_id' => (string) ($row->device_order_id ?? ''),
                'part_number' => (string) ($row->part_number ?? ''),
                'device_type' => (string) ($row->device_type ?? ''),
                'serial_number' => (string) ($row->serial_number ?? ''),
                'model_type' => (string) ($row->model_type ?? ''),
                'processor' => (string) ($row->processor ?? ''),
                'ram' => (string) ($row->ram ?? ''),
                'storage' => (string) ($row->storage ?? ''),
                'os' => (string) ($row->os ?? ''),
                'grade' => (string) ($row->cosmetic_condition_grade ?? ''),
                'next_step' => (string) ($row->next_step ?? ''),
                'marketplace_status' => (string) ($row->pk_status ?? ''),
                'pk_date' => $this->dateOnly($row->pk_date),
                'asin' => (string) ($row->asin ?? ''),
                'marketplace_workflow_stage' => $stage,
                'marketplace_activity_at' => $this->dateTime($row->marketplace_activity_at),
                'marketplace_activity_date' => $this->dateOnly($row->marketplace_activity_at),
                'marketplace_activity_month' => $this->monthOnly($row->marketplace_activity_at),
                'marketplace_actor' => $actor,
                'marketplace_listing_status' => MarketplaceListingStatus::normalize((string) ($row->marketplace_listing_status ?? '')),
                'marketplace_listed_type' => (string) ($row->marketplace_listed_type ?? ''),
                'marketplace_processed_at' => $this->dateTime($row->marketplace_processed_at),
                'marketplace_processed_by' => (string) ($row->marketplace_processed_by ?? ''),
                'marketplace_processed_date' => $this->dateOnly($row->marketplace_processed_at),
                'marketplace_listed_at' => $this->dateTime($row->marketplace_listed_at),
                'marketplace_listed_date' => $this->dateOnly($row->marketplace_listed_at),
                'returned_date' => $this->dateOnly($row->returned_date),
                'created_at' => $this->dateTime($row->created_at),
                'created_date' => $this->dateOnly($row->created_at),
                'updated_at' => $this->dateTime($row->updated_at),
                'updated_date' => $this->dateOnly($row->updated_at),
                ];
            })
            ->all();
    }

    private function marketplaceActivityExpression(string $preset, bool $hasReturnedDate): string
    {
        return match ($preset) {
            'marketplace_pending_processing' => 'rows.marketplace_pushed_at',
            'marketplace_processed' => 'rows.marketplace_processed_at',
            'marketplace_listed', 'marketplace_sold' => 'rows.marketplace_listed_at',
            'marketplace_returns' => $hasReturnedDate ? 'rows.returned_date' : 'rows.updated_at',
            default => $hasReturnedDate
                ? 'COALESCE(rows.returned_date, rows.marketplace_listed_at, rows.marketplace_processed_at, rows.marketplace_pushed_at)'
                : 'COALESCE(rows.marketplace_listed_at, rows.marketplace_processed_at, rows.marketplace_pushed_at)',
        };
    }

    private function applyMarketplaceStageFilter($query, string $preset, bool $hasReturned): void
    {
        $returnedCondition = fn ($inner) => $hasReturned
            ? $inner->whereNull('rows.returned')->orWhere('rows.returned', 0)->orWhere('rows.returned', '0')
            : $inner;

        match ($preset) {
            'marketplace_pending_processing' => $query
                ->whereNotNull('rows.marketplace_pushed_at')
                ->whereNull('rows.marketplace_processed_at')
                ->where(fn ($inner) => $inner->whereNull('rows.pk_status')->orWhere('rows.pk_status', '')->orWhereRaw('LOWER(rows.pk_status) NOT IN (?, ?, ?)', $this->listedPkStatusKeys()))
                ->where($returnedCondition),
            'marketplace_processed' => $query
                ->whereNotNull('rows.marketplace_processed_at')
                ->where(fn ($inner) => $inner->whereNull('rows.marketplace_listing_status')->orWhereRaw('LOWER(rows.marketplace_listing_status) NOT IN (?, ?, ?)', ['active listing', 'listing active', 'sold']))
                ->where($returnedCondition),
            'marketplace_listed' => $query
                ->whereNotNull('rows.marketplace_processed_at')
                ->whereRaw('LOWER(rows.marketplace_listing_status) IN (?, ?)', ['active listing', 'listing active'])
                ->where($returnedCondition),
            'marketplace_sold' => $query->whereRaw('LOWER(rows.marketplace_listing_status) = ?', ['sold']),
            'marketplace_returns' => $hasReturned ? $query->where('rows.returned', 1) : $query->whereRaw('1 = 0'),
            default => $query->where(function ($inner) use ($hasReturned): void {
                $inner->whereNotNull('rows.marketplace_pushed_at')
                    ->orWhereNotNull('rows.marketplace_processed_at')
                    ->orWhereNotNull('rows.marketplace_listed_at');
                if ($hasReturned) {
                    $inner->orWhere('rows.returned', 1);
                }
            }),
        };
    }

    /**
     * @return list<string>
     */
    private function listedPkStatuses(): array
    {
        return ['FBA Listing Created', 'FBM Listing Created', 'Other Markets - listed'];
    }

    /**
     * @return list<string>
     */
    private function listedPkStatusKeys(): array
    {
        return array_map('strtolower', $this->listedPkStatuses());
    }

    /**
     * @param array<string, mixed> $row
     */
    private function marketplaceStage(array $row): string
    {
        if ((string) ($row['returned'] ?? '') === '1' || ($row['returned'] ?? null) === 1 || ($row['returned'] ?? null) === true) {
            return 'Returns';
        }
        if (MarketplaceListingStatus::isSold((string) ($row['marketplace_listing_status'] ?? ''))) {
            return 'Sold';
        }
        if (
            trim((string) ($row['marketplace_processed_at'] ?? '')) !== ''
            && MarketplaceListingStatus::isActiveListing((string) ($row['marketplace_listing_status'] ?? ''))
        ) {
            return 'Listed';
        }
        if (trim((string) ($row['marketplace_processed_at'] ?? '')) !== '') {
            return 'Processed';
        }
        if (
            trim((string) ($row['marketplace_pushed_at'] ?? '')) !== ''
            && ! in_array(MarketplacePkStatus::normalize((string) ($row['pk_status'] ?? '')), $this->listedPkStatuses(), true)
        ) {
            return 'Pending Processing';
        }

        return '';
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function marketplaceJourneyEvents(int $orderId): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $hasReturned = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned');
        $hasReturnedDate = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned_date');

        $rows = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $orderId)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->select([
                'id',
                'serial_number',
                'device_type',
                'inventory_type',
                'marketplace_pushed_at',
                'marketplace_pushed_by',
                'marketplace_processed_at',
                'marketplace_processed_by',
                'marketplace_listing_status',
                'marketplace_listed_at',
            ])
            ->when($hasReturned, fn ($q) => $q->addSelect('returned'), fn ($q) => $q->selectRaw('0 as returned'))
            ->when($hasReturnedDate, fn ($q) => $q->addSelect('returned_date'), fn ($q) => $q->selectRaw('NULL as returned_date'))
            ->get();

        $events = [];
        foreach ($rows as $row) {
            $device = trim(implode(' ', array_filter([
                (string) ($row->device_type ?: $row->inventory_type ?: 'Device row'),
                $row->serial_number ? '#'.$row->serial_number : '',
            ])));

            if ($row->marketplace_pushed_at) {
                $events[] = $this->journeyEvent('Pending Processing', 'Marketplace', $device.' pushed', $row->marketplace_pushed_at, (string) ($row->marketplace_pushed_by ?? ''), [
                    'journey_phase' => self::JOURNEY_PHASE_MARKETPLACE,
                    'journey_sort' => self::MARKETPLACE_JOURNEY_SORT['Pending Processing'],
                ]);
            }

            if ($row->marketplace_processed_at) {
                $events[] = $this->journeyEvent('Processed', 'Marketplace', $device.' processed', $row->marketplace_processed_at, (string) ($row->marketplace_processed_by ?? ''), [
                    'journey_phase' => self::JOURNEY_PHASE_MARKETPLACE,
                    'journey_sort' => self::MARKETPLACE_JOURNEY_SORT['Processed'],
                ]);
            }

            if ($row->marketplace_listed_at && MarketplaceListingStatus::isActiveListing((string) ($row->marketplace_listing_status ?? ''))) {
                $events[] = $this->journeyEvent('Listed', 'Marketplace', $device.' listed', $row->marketplace_listed_at, (string) ($row->marketplace_processed_by ?? ''), [
                    'journey_phase' => self::JOURNEY_PHASE_MARKETPLACE,
                    'journey_sort' => self::MARKETPLACE_JOURNEY_SORT['Listed'],
                ]);
            }

            if ($row->marketplace_listed_at && MarketplaceListingStatus::isSold((string) ($row->marketplace_listing_status ?? ''))) {
                $events[] = $this->journeyEvent('Sold', 'Marketplace', $device.' sold', $row->marketplace_listed_at, (string) ($row->marketplace_processed_by ?? ''), [
                    'journey_phase' => self::JOURNEY_PHASE_MARKETPLACE,
                    'journey_sort' => self::MARKETPLACE_JOURNEY_SORT['Sold'],
                ]);
            }

            if (($row->returned ?? null) && $row->returned_date) {
                $events[] = $this->journeyEvent('Returns', 'Marketplace', $device.' returned', $row->returned_date, '', [
                    'journey_phase' => self::JOURNEY_PHASE_MARKETPLACE,
                    'journey_sort' => self::MARKETPLACE_JOURNEY_SORT['Returns'],
                ]);
            }
        }

        return $events;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function orderJourneyDevices(int $orderId, object $order): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $hasReturned = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned');
        $hasReturnedDate = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned_date');
        $movementLogs = $this->marketplaceJourneyMovementLogs($orderId);

        $rows = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $orderId)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->select([
                'id',
                'row_index',
                'source_order_id',
                'inventory_type',
                'inventory_number',
                'order_id',
                'device_type',
                'serial_number',
                'model_type',
                'part_number',
                'location',
                'next_step',
                'pk_status',
                'marketplace_pushed_at',
                'marketplace_pushed_by',
                'marketplace_processed_at',
                'marketplace_processed_by',
                'marketplace_listing_status',
                'marketplace_listed_type',
                'marketplace_listed_at',
            ])
            ->when($hasReturned, fn ($q) => $q->addSelect('returned'), fn ($q) => $q->selectRaw('0 as returned'))
            ->when($hasReturnedDate, fn ($q) => $q->addSelect('returned_date'), fn ($q) => $q->selectRaw('NULL as returned_date'))
            ->orderBy('row_index')
            ->get();

        return $rows->map(function (object $row) use ($movementLogs, $order): array {
            $lookupKeys = $this->marketplaceRowLookupKeys($row);
            $movements = [];
            foreach ($lookupKeys as $key) {
                foreach ($movementLogs[$key] ?? [] as $movement) {
                    $signature = implode('|', [
                        (string) ($movement['stage'] ?? ''),
                        (string) ($movement['occurred_at'] ?? ''),
                        (string) ($movement['actor'] ?? ''),
                        (string) ($movement['status'] ?? ''),
                    ]);
                    $movements[$signature] = $movement;
                }
            }

            $movementList = array_values($movements);
            usort($movementList, fn (array $left, array $right): int => strcmp(
                (string) ($left['occurred_at'] ?? ''),
                (string) ($right['occurred_at'] ?? ''),
            ));

            $lastMovement = end($movementList) ?: null;
            $deviceLabel = trim(implode(' ', array_filter([
                (string) ($row->device_type ?: $row->inventory_type ?: 'Device row'),
                (string) ($row->model_type ?? ''),
            ])));

            return [
                'summary_row_id' => (int) $row->id,
                'parent_order_id' => (int) ($order->id ?? 0),
                'parent_source_order_id' => (string) ($order->source_order_id ?? $row->source_order_id ?? ''),
                'parent_order_title' => (string) ($order->title ?? ''),
                'device_label' => $deviceLabel !== '' ? $deviceLabel : 'Device row',
                'inventory_type' => (string) ($row->inventory_type ?? ''),
                'inventory_number' => (string) ($row->inventory_number ?? ''),
                'device_order_id' => (string) ($row->order_id ?? ''),
                'serial_number' => (string) ($row->serial_number ?? ''),
                'part_number' => (string) ($row->part_number ?? ''),
                'location' => (string) ($row->location ?? ''),
                'next_step' => (string) ($row->next_step ?? ''),
                'pk_status' => (string) ($row->pk_status ?? ''),
                'marketplace_listing_status' => (string) ($row->marketplace_listing_status ?? ''),
                'marketplace_listed_type' => (string) ($row->marketplace_listed_type ?? ''),
                'current_stage' => $this->marketplaceStage((array) $row),
                'last_activity_at' => (string) ($lastMovement['occurred_at'] ?? ''),
                'last_activity_date' => (string) ($lastMovement['occurred_date'] ?? ''),
                'last_activity_stage' => (string) ($lastMovement['stage'] ?? ''),
                'last_activity_status' => (string) ($lastMovement['status'] ?? ''),
                'last_activity_actor' => (string) ($lastMovement['actor'] ?? ''),
                'movements' => $movementList,
            ];
        })->all();
    }

    /**
     * @return array<string, array<int, array<string, mixed>>>
     */
    private function marketplaceJourneyMovementLogs(int $orderId): array
    {
        if (! Schema::hasTable('activity_logs')) {
            return [];
        }

        $logs = DB::table('activity_logs as logs')
            ->leftJoin('users as actors', 'actors.id', '=', 'logs.actor_user_id')
            ->where('logs.entity_type', 'erp_order')
            ->where('logs.entity_id', $orderId)
            ->whereIn('logs.action', self::MARKETPLACE_ACTIVITY_ACTIONS)
            ->select([
                'logs.action',
                'logs.metadata',
                'logs.created_at',
                'actors.name as actor_name',
                'actors.email as actor_email',
            ])
            ->orderBy('logs.created_at')
            ->get();

        $grouped = [];
        foreach ($logs as $log) {
            $metadata = $this->activityLogMetadata($log->metadata ?? null);
            $movement = $this->movementFromActivityLog($log, $metadata);
            if ($movement === null) {
                continue;
            }

            foreach ($this->marketplaceLogLookupKeys($metadata) as $lookupKey) {
                $grouped[$lookupKey] ??= [];
                $grouped[$lookupKey][] = $movement;
            }
        }

        return $grouped;
    }

    /**
     * @return array<string, mixed>
     */
    private function activityLogMetadata(mixed $metadata): array
    {
        if (is_array($metadata)) {
            return $metadata;
        }

        if (is_string($metadata) && $metadata !== '') {
            $decoded = json_decode($metadata, true);
            return is_array($decoded) ? $decoded : [];
        }

        return [];
    }

    /**
     * @param array<string, mixed> $metadata
     * @return array<int, string>
     */
    private function marketplaceLogLookupKeys(array $metadata): array
    {
        $keys = [];
        foreach ([
            $metadata['serial_number'] ?? null,
            $metadata['order_id'] ?? null,
            $metadata['processed_order_id'] ?? null,
            $metadata['sold_order_id'] ?? null,
        ] as $value) {
            $normalized = $this->normalizeLookupValue($value);
            if ($normalized !== '') {
                $keys[] = $normalized;
            }
        }

        return array_values(array_unique($keys));
    }

    /**
     * @return array<int, string>
     */
    private function marketplaceRowLookupKeys(object $row): array
    {
        $keys = [];
        foreach ([$row->serial_number ?? null, $row->order_id ?? null] as $value) {
            $normalized = $this->normalizeLookupValue($value);
            if ($normalized !== '') {
                $keys[] = $normalized;
            }
        }

        return array_values(array_unique($keys));
    }

    private function normalizeLookupValue(mixed $value): string
    {
        return strtolower(trim((string) ($value ?? '')));
    }

    /**
     * @param array<string, mixed> $metadata
     * @return array<string, mixed>|null
     */
    private function movementFromActivityLog(object $log, array $metadata): ?array
    {
        $actor = trim((string) (($log->actor_name ?? '') ?: ($log->actor_email ?? '')));
        $createdAt = $log->created_at ?? null;

        return match ((string) $log->action) {
            'order.marketplace_summary_row_pushed' => $this->journeyEvent('Pending Processing', 'Marketplace', 'Device pushed to marketplace queue', $createdAt, $actor),
            'order.marketplace_summary_row_processed' => $this->journeyEvent('Processed', 'Marketplace', 'Device moved to processed', $createdAt, $actor),
            'order.marketplace_summary_row_pulled' => $this->journeyEvent('Pulled', 'Marketplace', 'Device pulled from marketplace', $createdAt, $actor),
            'order.marketplace_summary_row_lost' => $this->journeyEvent('Lost', 'Marketplace', 'Device marked lost from marketplace', $createdAt, $actor),
            'order.marketplace_summary_row_unlisted' => $this->journeyEvent(
                'Pending Processing',
                'Marketplace',
                trim(implode(' ', array_filter([
                    'Device unlisted from marketplace',
                    ! empty($metadata['after']['marketplace_unlist_reason'])
                        ? '— '.(string) $metadata['after']['marketplace_unlist_reason']
                        : '',
                ]))),
                $createdAt,
                $actor,
            ),
            'order.returns_summary_row_returned_to_processed' => $this->journeyEvent(
                'Returned to processed',
                'Marketplace',
                trim(implode(' ', array_filter([
                    'Device moved back to processed',
                    ! empty($metadata['processed_order_id']) ? '(processed '.$metadata['processed_order_id'].')' : '',
                ]))),
                $createdAt,
                $actor,
            ),
            'order.marketplace_summary_row_updated', 'order.returns_summary_row_updated' => $this->movementFromUpdateMetadata($metadata, $createdAt, $actor),
            default => null,
        };
    }

    /**
     * @param array<string, mixed> $metadata
     * @return array<string, mixed>|null
     */
    private function movementFromUpdateMetadata(array $metadata, mixed $createdAt, string $actor): ?array
    {
        $before = is_array($metadata['before'] ?? null) ? $metadata['before'] : [];
        $after = is_array($metadata['after'] ?? null) ? $metadata['after'] : [];

        $beforeListing = (string) ($before['marketplace_listing_status'] ?? '');
        $afterListing = (string) ($after['marketplace_listing_status'] ?? '');
        if ($beforeListing !== $afterListing && MarketplaceListingStatus::isSold($afterListing)) {
            return $this->journeyEvent('Sold', 'Marketplace', 'Device marked sold', $createdAt, $actor);
        }
        if ($beforeListing !== $afterListing && MarketplaceListingStatus::isActiveListing($afterListing)) {
            return $this->journeyEvent('Listed', 'Marketplace', 'Device moved to listed', $createdAt, $actor);
        }

        $beforeReturned = (int) ($before['returned'] ?? 0);
        $afterReturned = (int) ($after['returned'] ?? 0);
        if ($beforeReturned !== $afterReturned && $afterReturned === 1) {
            return $this->journeyEvent('Returns', 'Marketplace', 'Device marked returned', $createdAt, $actor);
        }

        return null;
    }

    /**
     * @param array<string, mixed> $extra
     * @return array<string, mixed>
     */
    private function journeyEvent(string $stage, string $workflow, string $status, mixed $occurredAt, string $actor = '', array $extra = []): array
    {
        return array_merge([
            'stage' => $stage,
            'workflow' => $workflow,
            'status' => $status,
            'occurred_at' => $this->dateTime($occurredAt),
            'occurred_date' => $this->dateOnly($occurredAt),
            'actor' => $actor,
        ], $extra);
    }

    private function journeyWorkflowLabel(string $track): string
    {
        return match ($track) {
            'scheduled', 'serialization' => 'Inbound Asset Processing',
            'itad_serialization', 'data_wipe', 'physical_destruction', 'buyback' => 'ITAD',
            default => 'Workflow',
        };
    }

    /**
     * @param array<int, array<string, mixed>> $events
     * @return array<int, array<string, mixed>>
     */
    private function sortJourneyEvents(array $events): array
    {
        usort($events, function (array $left, array $right): int {
            $phase = ((int) ($left['journey_phase'] ?? 999)) <=> ((int) ($right['journey_phase'] ?? 999));
            if ($phase !== 0) {
                return $phase;
            }

            $sort = ((int) ($left['journey_sort'] ?? 0)) <=> ((int) ($right['journey_sort'] ?? 0));
            if ($sort !== 0) {
                return $sort;
            }

            return strcmp((string) ($left['occurred_at'] ?? ''), (string) ($right['occurred_at'] ?? ''));
        });

        return array_values(array_map(
            static fn (array $event): array => array_diff_key($event, array_flip(['journey_phase', 'journey_sort'])),
            $events,
        ));
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function workflowDeviceRecords(string $workflowPreset, ?string $from, ?string $to): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows') || ! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        $query = DB::table('erp_order_inventory_summary_rows as rows')
            ->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'rows.company_id')
            ->whereNull('orders.deleted_at')
            ->whereExists(function ($sub) use ($workflowPreset): void {
                $sub->from('erp_order_status_tracks as tracks')
                    ->whereColumn('tracks.erp_order_id', 'orders.id')
                    ->where(function ($inner): void {
                        $inner->whereNotNull('tracks.status')
                            ->orWhereNotNull('tracks.updated_at_from_payload');
                    });
                $this->applyWorkflowPresetFilter($sub, $workflowPreset, 'all');
            });

        $this->applyDateRange($query, 'orders.pickup_date', $from, $to);

        return $query
            ->select([
                'rows.id',
                'rows.erp_order_id',
                'rows.source_order_id',
                'rows.inventory_type',
                'rows.inventory_number',
                'rows.order_id as device_order_id',
                'rows.part_number',
                'rows.device_type',
                'rows.serial_number',
                'rows.model_type',
                'rows.processor',
                'rows.ram',
                'rows.storage',
                'rows.os',
                'rows.cosmetic_condition_grade',
                'rows.next_step',
                'rows.pk_status',
                'rows.pk_date',
                'rows.asin',
                'orders.pickup_date',
                'orders.created_at',
                'orders.updated_at',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->orderByDesc('orders.pickup_date')
            ->orderByDesc('rows.id')
            ->limit(5000)
            ->get()
            ->map(fn ($row) => [
                '__dataset' => 'devices',
                '__company_id' => (int) ($row->company_id ?? 0),
                '__order_id' => (int) ($row->erp_order_id ?? 0),
                '__device_count' => 1,
                '__rough_quantity' => 0,
                'company_id' => (int) ($row->company_id ?? 0),
                'company_name' => (string) ($row->company_name ?? ''),
                'order_internal_id' => (int) ($row->erp_order_id ?? 0),
                'source_order_id' => (string) ($row->source_order_id ?? ''),
                'inventory_type' => (string) ($row->inventory_type ?? ''),
                'inventory_number' => (string) ($row->inventory_number ?? ''),
                'device_order_id' => (string) ($row->device_order_id ?? ''),
                'part_number' => (string) ($row->part_number ?? ''),
                'device_type' => (string) ($row->device_type ?? ''),
                'serial_number' => (string) ($row->serial_number ?? ''),
                'model_type' => (string) ($row->model_type ?? ''),
                'processor' => (string) ($row->processor ?? ''),
                'ram' => (string) ($row->ram ?? ''),
                'storage' => (string) ($row->storage ?? ''),
                'os' => (string) ($row->os ?? ''),
                'grade' => (string) ($row->cosmetic_condition_grade ?? ''),
                'next_step' => (string) ($row->next_step ?? ''),
                'marketplace_status' => (string) ($row->pk_status ?? ''),
                'pk_date' => $this->dateOnly($row->pk_date),
                'asin' => (string) ($row->asin ?? ''),
                'pickup_date' => $this->dateOnly($row->pickup_date),
                'created_at' => $this->dateTime($row->created_at),
                'created_date' => $this->dateOnly($row->created_at),
                'updated_at' => $this->dateTime($row->updated_at),
                'updated_date' => $this->dateOnly($row->updated_at),
            ])
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function deviceRecords(string $preset, ?string $from, ?string $to): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $query = DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'rows.company_id')
            ->whereNull('orders.deleted_at');

        if ($preset === 'devices_uninspected') {
            $query->whereRaw("LOWER(COALESCE(NULLIF(TRIM(rows.device_type), ''), NULLIF(TRIM(rows.inventory_type), ''))) = ?", ['laptop'])
                ->where(fn ($inner) => $inner->whereNull('rows.next_step')->orWhereRaw("TRIM(rows.next_step) = ''"));
        }

        $dateColumn = $preset === 'devices_marketplace' ? 'rows.pk_date' : 'orders.created_at';
        $this->applyDateRange($query, $dateColumn, $from, $to);

        return $query
            ->select([
                'rows.id',
                'rows.erp_order_id',
                'rows.source_order_id',
                'rows.inventory_type',
                'rows.inventory_number',
                'rows.order_id as device_order_id',
                'rows.part_number',
                'rows.device_type',
                'rows.serial_number',
                'rows.model_type',
                'rows.processor',
                'rows.ram',
                'rows.storage',
                'rows.os',
                'rows.cosmetic_condition_grade',
                'rows.next_step',
                'rows.pk_status',
                'rows.pk_date',
                'rows.asin',
                'orders.created_at',
                'orders.updated_at',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->orderByDesc($dateColumn)
            ->limit(5000)
            ->get()
            ->map(fn ($row) => [
                '__dataset' => 'devices',
                '__company_id' => (int) ($row->company_id ?? 0),
                '__order_id' => (int) ($row->erp_order_id ?? 0),
                '__device_count' => 1,
                '__rough_quantity' => 0,
                'company_id' => (int) ($row->company_id ?? 0),
                'company_name' => (string) ($row->company_name ?? ''),
                'order_internal_id' => (int) ($row->erp_order_id ?? 0),
                'source_order_id' => (string) ($row->source_order_id ?? ''),
                'inventory_type' => (string) ($row->inventory_type ?? ''),
                'inventory_number' => (string) ($row->inventory_number ?? ''),
                'device_order_id' => (string) ($row->device_order_id ?? ''),
                'part_number' => (string) ($row->part_number ?? ''),
                'device_type' => (string) ($row->device_type ?? ''),
                'serial_number' => (string) ($row->serial_number ?? ''),
                'model_type' => (string) ($row->model_type ?? ''),
                'processor' => (string) ($row->processor ?? ''),
                'ram' => (string) ($row->ram ?? ''),
                'storage' => (string) ($row->storage ?? ''),
                'os' => (string) ($row->os ?? ''),
                'grade' => (string) ($row->cosmetic_condition_grade ?? ''),
                'next_step' => (string) ($row->next_step ?? ''),
                'marketplace_status' => (string) ($row->pk_status ?? ''),
                'pk_date' => $this->dateOnly($row->pk_date),
                'asin' => (string) ($row->asin ?? ''),
                'created_at' => $this->dateTime($row->created_at),
                'created_date' => $this->dateOnly($row->created_at),
                'updated_at' => $this->dateTime($row->updated_at),
                'updated_date' => $this->dateOnly($row->updated_at),
            ])
            ->all();
    }

    private function applyDateRange($query, string $columnOrExpression, ?string $from, ?string $to): void
    {
        if ($from !== null && trim($from) !== '') {
            $query->whereDate(DB::raw($columnOrExpression), '>=', $from);
        }

        if ($to !== null && trim($to) !== '') {
            $query->whereDate(DB::raw($columnOrExpression), '<=', $to);
        }
    }

    private function isInboundWorkflowPreset(string $preset): bool
    {
        return str_starts_with($preset, 'inbound_') && ! str_ends_with($preset, '_devices');
    }

    private function statusLabel(mixed $value): string
    {
        return str_replace('_', ' ', trim((string) ($value ?? '')));
    }

    private function dateTime(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        try {
            return Carbon::parse($value)->toISOString();
        } catch (\Throwable) {
            return (string) $value;
        }
    }

    private function dateOnly(mixed $value): string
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

    private function monthOnly(mixed $value): string
    {
        $date = $this->dateOnly($value);
        return $date !== '' ? substr($date, 0, 7) : '';
    }
}
