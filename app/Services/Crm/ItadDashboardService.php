<?php

namespace App\Services\Crm;

use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ItadDashboardService
{
    private const SERVICE_LABELS = [
        ErpOrderStatusService::TRACK_ITAD_SERIALIZATION => 'ITAD Serialization',
        ErpOrderStatusService::TRACK_DATA_WIPE => 'Data Wipe',
        ErpOrderStatusService::TRACK_PHYSICAL_DESTRUCTION => 'Physical Destruction',
        ErpOrderStatusService::TRACK_BUYBACK => 'Buyback',
    ];

    public function __construct(
        private readonly ErpOrderStatusService $statusService,
        private readonly ItadDashboardClassifier $classifier,
    ) {}

    public function build(User $user): array
    {
        $permissions = $user->getAllPermissions()->pluck('name')->all();
        $visibleServices = $this->classifier->visibleServices($permissions);
        $orders = $this->loadOrderSnapshots();
        $now = now();
        $weekStart = $now->copy()->subDays(7);

        $metrics = [
            'active_orders' => 0,
            'pending_queues' => 0,
            'in_progress' => 0,
            'completed_this_week' => 0,
            'marketplace_ready' => 0,
            'uninspected_units' => $this->countUninspectedLaptopUnits(),
        ];

        $queueCounts = [];
        $queueRows = [];
        foreach ($visibleServices as $service) {
            $queueCounts[$service] = [
                'pending' => 0,
                'in_progress' => 0,
                'completed' => 0,
            ];
            $queueRows[$service] = [
                'pending' => [],
                'in_progress' => [],
                'completed' => [],
            ];
        }

        $attentionRows = [];
        $serializationReadiness = [
            'summary_table_missing' => 0,
            'summary_table_unlocked' => 0,
            'missing_serials' => 0,
            'locked_or_completed' => 0,
        ];
        $marketplaceReadiness = [
            'ready_to_push' => 0,
            'blocked' => 0,
            'already_pushed' => 0,
        ];
        $recentActivity = [];
        $completedThisWeekOrderIds = [];
        $activeOrderRows = [];
        $marketplaceReadyRows = [];
        $marketplacePushedRows = [];
        $marketplacePendingRows = [];
        $summaryMissingRows = [];
        $summaryUnlockedRows = [];
        $missingSerialRows = [];

        foreach ($orders as $order) {
            $current = $order['current_statuses'];
            $services = $order['services'];
            $serializationServices = $order['serialization_services'];
            $summaryLocked = $order['summary_table_locked'];
            $summaryHasContent = $order['summary_table_has_content'];

            if (! $this->classifier->sortingComplete($current)) {
                continue;
            }

            $filteredStatuses = $this->statusService->filterInhouseTracksBySelectedServices(
                $current,
                $services,
                $serializationServices,
            );

            foreach ($visibleServices as $service) {
                foreach (['pending', 'in_progress', 'completed'] as $stage) {
                    if ($this->classifier->orderMatchesServiceStage(
                        $service,
                        $stage,
                        $filteredStatuses,
                        $services,
                        $serializationServices,
                        $summaryLocked,
                        $summaryHasContent,
                    )) {
                        $queueCounts[$service][$stage]++;
                        if (count($queueRows[$service][$stage]) < 5) {
                            $queueRows[$service][$stage][] = $this->compactOrderRow($order, [
                                'track' => $service,
                                'track_label' => self::SERVICE_LABELS[$service] ?? $service,
                                'status' => $filteredStatuses[$service] ?? null,
                                'updated_at' => $order['track_activity'][$service]['updated_at'] ?? null,
                            ]);
                        }
                        if ($stage === 'pending') {
                            $metrics['pending_queues']++;
                        } elseif ($stage === 'in_progress') {
                            $metrics['in_progress']++;
                        }
                    }
                }

                $completedStatus = $filteredStatuses[$service] ?? null;
                if (
                    is_string($completedStatus)
                    && str_ends_with($completedStatus, '_completed')
                    && $this->trackCompletedThisWeek($order, $service, $weekStart)
                ) {
                    $completedThisWeekOrderIds[$order['id']] = true;
                }
            }

            if ($this->classifier->orderIsActiveItadWork(
                $filteredStatuses,
                $services,
                $serializationServices,
                $visibleServices,
                $summaryLocked,
                $summaryHasContent,
            )) {
                $metrics['active_orders']++;
                if (count($activeOrderRows) < 8) {
                    $activeOrderRows[] = $this->compactOrderRow($order);
                }
            }

            $marketplaceReady = $this->classifier->orderMarketplaceReady(
                $filteredStatuses,
                $services,
                $serializationServices,
                $summaryLocked,
            );
            $pushedAt = trim((string) ($order['marketplace_pushed_at'] ?? ''));
            if ($pushedAt !== '') {
                $marketplaceReadiness['already_pushed']++;
                if (count($marketplacePushedRows) < 12) {
                    $marketplacePushedRows[] = $this->compactOrderRow($order, [
                        'issue' => 'Pushed',
                        'updated_at' => $pushedAt,
                    ]);
                }
            } elseif ($marketplaceReady) {
                $marketplaceReadiness['ready_to_push']++;
                $metrics['marketplace_ready']++;
                if (count($marketplaceReadyRows) < 8) {
                    $marketplaceReadyRows[] = $this->compactOrderRow($order, [
                        'issue' => 'Ready to push',
                    ]);
                }
            } elseif ($this->classifier->sortingComplete($filteredStatuses)) {
                $marketplaceReadiness['blocked']++;
                if (count($marketplacePendingRows) < 12) {
                    $marketplacePendingRows[] = $this->compactOrderRow($order, [
                        'issue' => 'Pending',
                    ]);
                }
            }

            if ($this->statusService->requiresItadSerializationWorkflow($serializationServices)) {
                if (! $summaryHasContent && ! $summaryLocked) {
                    $serializationReadiness['summary_table_missing']++;
                    if (count($summaryMissingRows) < 8) {
                        $summaryMissingRows[] = $this->compactOrderRow($order, [
                            'issue' => 'Summary table missing',
                        ]);
                    }
                } elseif ($summaryHasContent && ! $summaryLocked) {
                    $serializationReadiness['summary_table_unlocked']++;
                    if (count($summaryUnlockedRows) < 8) {
                        $summaryUnlockedRows[] = $this->compactOrderRow($order, [
                            'issue' => 'Summary table unlocked',
                        ]);
                    }
                }
                if ($order['missing_serial_count'] > 0) {
                    $serializationReadiness['missing_serials']++;
                    if (count($missingSerialRows) < 8) {
                        $missingSerialRows[] = $this->compactOrderRow($order, [
                            'issue' => $order['missing_serial_count'].' missing serials',
                        ]);
                    }
                }
                if ($summaryLocked || $this->classifier->itadSerializationWorkflowComplete(
                    $filteredStatuses,
                    $serializationServices,
                    $summaryLocked,
                )) {
                    $serializationReadiness['locked_or_completed']++;
                }
            }

            foreach ($visibleServices as $track) {
                $status = $filteredStatuses[$track] ?? null;
                if (! $this->classifier->isSlaAttentionTrack(
                    $track,
                    is_string($status) ? $status : null,
                    $order['track_activity'],
                    $visibleServices,
                    $now,
                )) {
                    continue;
                }

                $activity = $order['track_activity'][$track] ?? [];
                $attentionRows[] = [
                    'order_id' => $order['id'],
                    'source_order_id' => $order['source_order_id'],
                    'company_id' => $order['company_id'],
                    'company_name' => $order['company_name'],
                    'track' => $track,
                    'track_label' => self::SERVICE_LABELS[$track] ?? $track,
                    'status' => $status,
                    'business_days' => $this->businessDaysForTrack($order, $track, $now),
                    'updated_at' => $activity['updated_at'] ?? null,
                    'updated_by_name' => $activity['updated_by_name'] ?? null,
                ];
            }

            foreach ($order['track_activity'] as $track => $activity) {
                if (! in_array($track, $visibleServices, true)) {
                    continue;
                }
                $status = $filteredStatuses[$track] ?? null;
                if (! is_string($status) || $status === '') {
                    continue;
                }
                $updatedAt = trim((string) ($activity['updated_at'] ?? ''));
                if ($updatedAt === '') {
                    continue;
                }
                $recentActivity[] = [
                    'order_id' => $order['id'],
                    'source_order_id' => $order['source_order_id'],
                    'company_id' => $order['company_id'],
                    'company_name' => $order['company_name'],
                    'track' => $track,
                    'track_label' => self::SERVICE_LABELS[$track] ?? $track,
                    'status' => $status,
                    'updated_at' => $updatedAt,
                    'updated_by_name' => $activity['updated_by_name'] ?? null,
                ];
            }
        }

        $metrics['completed_this_week'] = count($completedThisWeekOrderIds);

        usort($attentionRows, fn (array $left, array $right) => ($right['business_days'] ?? 0) <=> ($left['business_days'] ?? 0));
        $attentionRows = array_slice($attentionRows, 0, 12);

        usort($recentActivity, fn (array $left, array $right) => strcmp((string) ($right['updated_at'] ?? ''), (string) ($left['updated_at'] ?? '')));
        $recentActivity = array_slice($recentActivity, 0, 15);

        $serviceQueues = [];
        foreach ($visibleServices as $service) {
            $serviceQueues[] = [
                'service' => $service,
                'label' => self::SERVICE_LABELS[$service] ?? $service,
                'counts' => $queueCounts[$service] ?? ['pending' => 0, 'in_progress' => 0, 'completed' => 0],
                'rows' => $queueRows[$service] ?? ['pending' => [], 'in_progress' => [], 'completed' => []],
            ];
        }

        $workflowCards = [
            [
                'key' => 'sla_attention',
                'label' => 'SLA Attention',
                'count' => count($attentionRows),
                'orders' => array_slice(array_map(
                    fn (array $row) => [
                        'order_id' => $row['order_id'],
                        'source_order_id' => $row['source_order_id'],
                        'company_id' => $row['company_id'],
                        'company_name' => $row['company_name'],
                        'issue' => $row['track_label'].' · '.$row['business_days'].' business days',
                    ],
                    $attentionRows,
                ), 0, 8),
            ],
            [
                'key' => 'ready_to_push',
                'label' => 'Ready to Push',
                'count' => $marketplaceReadiness['ready_to_push'],
                'orders' => $marketplaceReadyRows,
            ],
            [
                'key' => 'missing_serials',
                'label' => 'Missing Serials',
                'count' => $serializationReadiness['missing_serials'],
                'orders' => $missingSerialRows,
            ],
            [
                'key' => 'summary_unlocked',
                'label' => 'Summary Unlocked',
                'count' => $serializationReadiness['summary_table_unlocked'],
                'orders' => $summaryUnlockedRows,
            ],
            [
                'key' => 'summary_missing',
                'label' => 'Summary Missing',
                'count' => $serializationReadiness['summary_table_missing'],
                'orders' => $summaryMissingRows,
            ],
            [
                'key' => 'uninspected_units',
                'label' => 'Uninspected Units',
                'count' => $metrics['uninspected_units'],
                'orders' => [],
            ],
            [
                'key' => 'active_orders',
                'label' => 'Active ITAD Work',
                'count' => $metrics['active_orders'],
                'orders' => $activeOrderRows,
            ],
        ];

        return [
            'generated_at' => $now->toIso8601String(),
            'visible_services' => $visibleServices,
            'metrics' => $metrics,
            'service_queues' => $serviceQueues,
            'marketplace_queues' => [
                'ready_to_push' => $marketplaceReadyRows,
                'already_pushed' => $marketplacePushedRows,
                'pending' => $marketplacePendingRows,
            ],
            'workflow_cards' => $workflowCards,
            'attention' => $attentionRows,
            'serialization_readiness' => $serializationReadiness,
            'marketplace_readiness' => $marketplaceReadiness,
            'recent_activity' => $recentActivity,
        ];
    }

    /**
     * Lightweight rollup for admin dashboard (metrics only, no queue hydration).
     *
     * @return array{active_orders: int, sla_attention: int, marketplace_ready: int, uninspected_units: int}
     */
    public function buildMetricsSummary(User $user): array
    {
        $payload = $this->build($user);

        return [
            'active_orders' => (int) ($payload['metrics']['active_orders'] ?? 0),
            'sla_attention' => count($payload['attention'] ?? []),
            'marketplace_ready' => (int) ($payload['marketplace_readiness']['ready_to_push'] ?? $payload['metrics']['marketplace_ready'] ?? 0),
            'uninspected_units' => (int) ($payload['metrics']['uninspected_units'] ?? 0),
        ];
    }

    private function countUninspectedLaptopUnits(): int
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return 0;
        }

        $query = DB::table('erp_order_inventory_summary_rows as rows')
            ->whereRaw("LOWER(COALESCE(NULLIF(TRIM(rows.device_type), ''), NULLIF(TRIM(rows.inventory_type), ''))) = 'laptop'")
            ->whereRaw("TRIM(COALESCE(rows.next_step, '')) = ''");

        if (Schema::hasTable('erp_orders')) {
            $query->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
                ->whereNull('orders.deleted_at');
        }

        return (int) $query->count();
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

        $summaryStats = DB::table('erp_order_inventory_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->where('source_kind', 'summary_table')
            ->selectRaw('erp_order_id, COUNT(*) as row_count, SUM(CASE WHEN TRIM(COALESCE(serial_number, "")) = "" THEN 1 ELSE 0 END) as missing_serial_count')
            ->groupBy('erp_order_id')
            ->get()
            ->keyBy('erp_order_id');

        $simpleStats = DB::table('erp_order_simple_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->selectRaw('erp_order_id, COUNT(*) as row_count')
            ->groupBy('erp_order_id')
            ->get()
            ->keyBy('erp_order_id');

        $snapshots = [];
        foreach ($orderRows as $row) {
            $orderId = (int) $row->id;
            $flat = $flatRows->get($orderId);
            $manual = $manualServices->get($orderId, collect());
            $inventory = $inventoryRows->get($orderId);
            $summary = $summaryStats->get($orderId);
            $simple = $simpleStats->get($orderId);

            $services = $this->linesFromText($flat?->manual_services_text)
                ?: $manual->where('service_type', 'service')->pluck('service_name')->values()->all();
            $serializationServices = $this->linesFromText($flat?->manual_serialization_services_text)
                ?: $manual->where('service_type', 'serialization_service')->pluck('service_name')->values()->all();

            $currentStatuses = [];
            $trackActivity = [];
            foreach ($statusRows->get($orderId, collect()) as $trackRow) {
                $track = (string) $trackRow->track;
                if ($trackRow->status !== null && $trackRow->status !== '') {
                    $currentStatuses[$track] = (string) $trackRow->status;
                }
                $updatedAt = $trackRow->updated_at_from_payload ?? $trackRow->updated_at;
                $trackActivity[$track] = [
                    'updated_at' => $updatedAt ? (string) $updatedAt : null,
                    'updated_by_name' => trim((string) ($trackRow->updated_by_name ?? '')) ?: null,
                ];
            }

            $summaryLayout = trim((string) ($inventory?->summary_layout ?? ''));
            $summaryRowCount = (int) ($summary?->row_count ?? 0);
            $simpleRowCount = (int) ($simple?->row_count ?? 0);
            $summaryTableLocked = trim((string) ($inventory?->summary_table_locked_at ?? '')) !== '';
            $summaryTableHasContent = $summaryLayout === 'simple'
                ? $simpleRowCount > 0
                : $summaryRowCount > 0;

            $snapshots[] = [
                'id' => $orderId,
                'source_order_id' => trim((string) ($row->source_order_id ?? '')) ?: ('#'.$orderId),
                'title' => trim((string) ($row->title ?? '')),
                'company_id' => $row->company_id ? (int) $row->company_id : null,
                'company_name' => trim((string) ($row->company_name ?? '')) ?: 'Unassigned company',
                'marketplace_pushed_at' => $row->marketplace_pushed_at,
                'services' => $services,
                'serialization_services' => $serializationServices,
                'current_statuses' => $currentStatuses,
                'track_activity' => $trackActivity,
                'summary_table_locked' => $summaryTableLocked,
                'summary_table_has_content' => $summaryTableHasContent,
                'missing_serial_count' => (int) ($summary?->missing_serial_count ?? 0),
            ];
        }

        return $snapshots;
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

  /** @param  array<string, mixed>  $order */
    private function trackCompletedThisWeek(array $order, string $track, Carbon $weekStart): bool
    {
        $status = $order['current_statuses'][$track] ?? null;
        if (! is_string($status) || ! str_ends_with($status, '_completed')) {
            return false;
        }

        $activity = $order['track_activity'][$track] ?? [];
        $raw = trim((string) ($activity['updated_at'] ?? ''));
        if ($raw === '') {
            return false;
        }

        return Carbon::parse($raw)->greaterThanOrEqualTo($weekStart);
    }

  /** @param  array<string, mixed>  $order */
    private function businessDaysForTrack(array $order, string $track, Carbon $now): int
    {
        $activity = $order['track_activity'][$track] ?? [];
        $raw = trim((string) ($activity['updated_at'] ?? ''));
        if ($raw === '') {
            return 0;
        }

        $calculator = app(\App\Services\Notifications\BusinessDayCalculator::class);

        return $calculator->businessDaysBetween(Carbon::parse($raw), $now);
    }
}
