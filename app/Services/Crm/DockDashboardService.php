<?php

namespace App\Services\Crm;

use App\Enums\ErpOrderStatus;
use App\Support\UsBusinessHours;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DockDashboardService
{
    private const TIME_ZONE = 'America/New_York';

    private const STALE_WORK_SECONDS = 14 * 24 * 60 * 60;

    /**
     * @return array<string, mixed>
     */
    public function build(): array
    {
        $orders = $this->loadOrderSnapshots();
        $weekDays = $this->buildCurrentWeekDayBuckets();
        $weekKeySet = array_fill_keys(array_column($weekDays, 'key'), true);
        $nowMs = now()->getTimestampMs();
        $todayKey = Carbon::now(self::TIME_ZONE)->startOfDay()->format('Y-m-d');

        $scheduledRows = array_values(array_filter(
            $orders,
            fn (array $order) => $this->orderIsInScheduledQueue($order),
        ));

        $weekPickups = $this->sortOrdersByPickupDate(array_values(array_filter(
            $scheduledRows,
            function (array $order) use ($weekKeySet): bool {
                $key = $this->pickupDateKey($order['pickup_date'] ?? '');

                return $key !== null && isset($weekKeySet[$key]);
            },
        )));

        $pickupsByDay = array_map(function (array $day) use ($weekPickups): array {
            $dayOrders = array_values(array_filter(
                $weekPickups,
                fn (array $order) => $this->pickupDateKey($order['pickup_date'] ?? '') === $day['key'],
            ));

            return [
                ...$day,
                'orders' => array_map(fn (array $order) => $this->mapOrderRow($order), $dayOrders),
            ];
        }, $weekDays);

        $dockReceivedRows = array_map(
            fn (array $order) => ['order' => $order, 'stage' => 'dock_received', 'stage_label' => 'Dock Received'],
            $scheduledRows,
        );

        $pendingProcessingRows = array_map(
            fn (array $order) => ['order' => $order, 'stage' => 'pending_processing', 'stage_label' => 'Pending Processing'],
            array_values(array_filter(
                $orders,
                fn (array $order) => $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationPending->value),
            )),
        );

        $pendingCombined = [...$dockReceivedRows, ...$pendingProcessingRows];
        usort($pendingCombined, fn (array $left, array $right) => $this->compareOrdersNewestFirst($left['order'], $right['order']));
        $pendingRows = array_map(
            fn (array $entry) => [
                ...$this->mapOrderRow($entry['order']),
                'stage' => $entry['stage'],
                'stage_label' => $entry['stage_label'],
            ],
            $pendingCombined,
        );

        $inProgressOrders = array_values(array_filter(
            $orders,
            fn (array $order) => $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationInProgress->value),
        ));
        usort($inProgressOrders, fn (array $left, array $right) => $this->compareOrdersNewestFirst($left, $right));
        $inProgressRows = array_map(
            fn (array $order) => [
                ...$this->mapOrderRow($order),
                'stage' => 'in_progress',
                'stage_label' => 'In Progress',
            ],
            $inProgressOrders,
        );

        $stalledRows = $this->buildStalledRows($orders, $scheduledRows, $nowMs);
        $dataQualityRows = $this->buildDataQualityRows($orders);
        $agingRows = $this->buildAgingRows($orders, $nowMs);

        $busiestDay = $pickupsByDay[0] ?? ['weekday' => '—', 'date_label' => '', 'key' => '', 'is_today' => false, 'orders' => []];
        foreach ($pickupsByDay as $day) {
            if (count($day['orders']) > count($busiestDay['orders'])) {
                $busiestDay = $day;
            }
        }

        $nextPickup = null;
        foreach (array_map(fn (array $order) => $this->mapOrderRow($order), $weekPickups) as $row) {
            $key = $this->pickupDateKey($row['pickup_date'] ?? '');
            if ($key !== null && $key >= $todayKey) {
                $nextPickup = $row;
                break;
            }
        }

        $dataQualityInProgressCount = count(array_filter(
            $orders,
            fn (array $order) => $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationPending->value)
                || $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationInProgress->value),
        ));

        return [
            'generated_at' => now()->toIso8601String(),
            'metrics' => [
                'week_pickups_count' => count($weekPickups),
                'dock_received_count' => count($dockReceivedRows),
                'pending_processing_count' => count($pendingProcessingRows),
                'pending_count' => count($pendingRows),
                'in_progress_count' => count($inProgressRows),
                'data_quality_in_progress_count' => $dataQualityInProgressCount,
            ],
            'busiest_day' => [
                'weekday' => $busiestDay['weekday'],
                'date_label' => $busiestDay['date_label'],
                'key' => $busiestDay['key'],
                'is_today' => (bool) ($busiestDay['is_today'] ?? false),
                'orders' => $busiestDay['orders'],
            ],
            'next_pickup' => $nextPickup,
            'pickups_by_day' => $pickupsByDay,
            'pending_rows' => $pendingRows,
            'in_progress_rows' => $inProgressRows,
            'stalled_rows' => $stalledRows,
            'data_quality_rows' => $dataQualityRows,
            'aging_rows' => $agingRows,
        ];
    }

    /**
     * @return array{sorting_in_progress: int, scheduled_pickups: int}
     */
    public function buildMetricsSummary(): array
    {
        $payload = $this->build();

        return [
            'sorting_in_progress' => (int) ($payload['metrics']['in_progress_count'] ?? 0),
            'scheduled_pickups' => (int) ($payload['metrics']['week_pickups_count'] ?? 0),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function loadOrderSnapshots(): array
    {
        if (! Schema::hasTable('erp_orders') || ! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        $candidateIds = DB::table('erp_order_status_tracks')
            ->where(function ($query): void {
                $query->where(function ($inner): void {
                    $inner->where('track', ErpOrderStatusService::TRACK_SCHEDULED)
                        ->where('status', ErpOrderStatus::Scheduled->value);
                })->orWhere(function ($inner): void {
                    $inner->where('track', ErpOrderStatusService::TRACK_SERIALIZATION)
                        ->whereIn('status', [
                            ErpOrderStatus::SerializationPending->value,
                            ErpOrderStatus::SerializationInProgress->value,
                        ]);
                });
            })
            ->pluck('erp_order_id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        if ($candidateIds === []) {
            return [];
        }

        $orderRows = DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->whereIn('orders.id', $candidateIds)
            ->select([
                'orders.id',
                'orders.source_order_id',
                'orders.company_id',
                'orders.pickup_date',
                'orders.serialization_pending_at',
                'orders.picked_up_at',
                'orders.updated_at',
                'orders.created_at',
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

        $missingNextStepCounts = [];
        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            $missingNextStepCounts = DB::table('erp_order_inventory_summary_rows')
                ->whereIn('erp_order_id', $orderIds)
                ->where('source_kind', 'summary_table')
                ->whereRaw('TRIM(COALESCE(next_step, "")) = ""')
                ->selectRaw('erp_order_id, COUNT(*) as missing_count')
                ->groupBy('erp_order_id')
                ->pluck('missing_count', 'erp_order_id')
                ->all();
        }

        $snapshots = [];
        foreach ($orderRows as $row) {
            $orderId = (int) $row->id;
            $currentStatuses = [];
            $trackActivity = [];
            foreach ($statusRows->get($orderId, collect()) as $trackRow) {
                $track = (string) $trackRow->track;
                $status = $trackRow->status !== null ? (string) $trackRow->status : '';
                if ($status !== '') {
                    $currentStatuses[$track] = $status;
                }
                $trackActivity[$track] = [
                    'updated_at' => $trackRow->updated_at_from_payload ?? $trackRow->updated_at,
                ];
            }

            $flatStatuses = array_values(array_unique(array_filter($currentStatuses)));

            $snapshots[] = [
                'id' => $orderId,
                'source_order_id' => (string) ($row->source_order_id ?? ''),
                'company_id' => $row->company_id !== null ? (int) $row->company_id : null,
                'company_name' => (string) ($row->company_name ?? ''),
                'pickup_date' => $row->pickup_date ? Carbon::parse($row->pickup_date)->format('Y-m-d') : '',
                'serialization_pending_at' => $row->serialization_pending_at,
                'picked_up_at' => $row->picked_up_at,
                'updated_at' => $row->updated_at,
                'created_at' => $row->created_at,
                'current_statuses' => $currentStatuses,
                'statuses' => $flatStatuses,
                'track_activity' => $trackActivity,
                'missing_next_step_count' => (int) ($missingNextStepCounts[$orderId] ?? 0),
            ];
        }

        return $snapshots;
    }

    /**
     * @return list<array{key: string, weekday: string, date_label: string, is_today: bool}>
     */
    private function buildCurrentWeekDayBuckets(): array
    {
        $today = Carbon::now(self::TIME_ZONE)->startOfDay();
        $todayKey = $today->format('Y-m-d');
        $weekStart = $today->copy()->startOfWeek(Carbon::SUNDAY);
        $days = [];

        for ($index = 0; $index < 7; $index++) {
            $date = $weekStart->copy()->addDays($index);
            $key = $date->format('Y-m-d');
            $days[] = [
                'key' => $key,
                'weekday' => $date->format('D'),
                'date_label' => $date->format('M j'),
                'is_today' => $key === $todayKey,
            ];
        }

        return $days;
    }

    /**
     * @param  array<string, mixed>  $order
     */
    private function orderIsInScheduledQueue(array $order): bool
    {
        $currentStatuses = is_array($order['current_statuses'] ?? null) ? $order['current_statuses'] : [];
        $flatStatuses = is_array($order['statuses'] ?? null) ? $order['statuses'] : [];
        $serialization = $currentStatuses[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null;

        if ($this->serializationWorkflowStarted($serialization, $flatStatuses)) {
            return false;
        }

        $scheduled = $currentStatuses[ErpOrderStatusService::TRACK_SCHEDULED] ?? null;
        if ($scheduled !== null && $scheduled !== '') {
            return $scheduled === ErpOrderStatus::Scheduled->value;
        }

        return in_array(ErpOrderStatus::Scheduled->value, $flatStatuses, true);
    }

    /**
     * @param  array<string, mixed>  $order
     */
    private function orderMatchesSerializationStatus(array $order, string $status): bool
    {
        $currentStatuses = is_array($order['current_statuses'] ?? null) ? $order['current_statuses'] : [];
        if (($currentStatuses[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null) === $status) {
            return true;
        }

        $flatStatuses = is_array($order['statuses'] ?? null) ? $order['statuses'] : [];

        return in_array($status, $flatStatuses, true);
    }

    /**
     * @param  list<string>  $flatStatuses
     */
    private function serializationWorkflowStarted(?string $serialization, array $flatStatuses): bool
    {
        $started = [
            ErpOrderStatus::SerializationPending->value,
            ErpOrderStatus::SerializationInProgress->value,
            ErpOrderStatus::SerializationCompleted->value,
        ];

        if ($serialization !== null && $serialization !== '' && in_array($serialization, $started, true)) {
            return true;
        }

        foreach ($flatStatuses as $status) {
            if (in_array($status, $started, true)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, mixed>  $order
     * @return array{id: int, source_order_id: string, company_name: string, pickup_date: string}
     */
    private function mapOrderRow(array $order): array
    {
        $id = (int) ($order['id'] ?? 0);
        $sourceOrderId = trim((string) ($order['source_order_id'] ?? ''));
        if ($sourceOrderId === '') {
            $sourceOrderId = 'ERP-'.$id;
        }

        return [
            'id' => $id,
            'source_order_id' => $sourceOrderId,
            'company_name' => (string) ($order['company_name'] ?? ''),
            'pickup_date' => (string) ($order['pickup_date'] ?? ''),
        ];
    }

    /**
     * @param  array<string, mixed>  $left
     * @param  array<string, mixed>  $right
     */
    private function compareOrdersNewestFirst(array $left, array $right): int
    {
        return $this->orderRecencyMs($right) <=> $this->orderRecencyMs($left);
    }

    /**
     * @param  array<string, mixed>  $order
     */
    private function orderRecencyMs(array $order): int
    {
        foreach ([$order['updated_at'] ?? null, $order['created_at'] ?? null, $order['pickup_date'] ?? null] as $raw) {
            if ($raw === null || $raw === '') {
                continue;
            }
            try {
                return Carbon::parse($raw)->getTimestampMs();
            } catch (\Throwable) {
                continue;
            }
        }

        return (int) ($order['id'] ?? 0);
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     * @return list<array<string, mixed>>
     */
    private function sortOrdersByPickupDate(array $orders): array
    {
        usort($orders, function (array $left, array $right): int {
            $leftKey = $this->pickupDateKey($left['pickup_date'] ?? '') ?? '';
            $rightKey = $this->pickupDateKey($right['pickup_date'] ?? '') ?? '';
            if ($leftKey === $rightKey) {
                return $this->compareOrdersNewestFirst($left, $right);
            }

            return $leftKey <=> $rightKey;
        });

        return $orders;
    }

    private function pickupDateKey(mixed $value): ?string
    {
        $raw = trim((string) $value);
        if ($raw === '') {
            return null;
        }
        if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $raw, $matches) === 1) {
            return $matches[1];
        }

        try {
            return Carbon::parse($raw, self::TIME_ZONE)->format('Y-m-d');
        } catch (\Throwable) {
            return null;
        }
    }

    /**
     * @param  array<string, mixed>  $order
     */
    private function parseDockWorkStartedMs(array $order): ?int
    {
        $trackActivity = is_array($order['track_activity'] ?? null) ? $order['track_activity'] : [];
        $serializationActivity = is_array($trackActivity[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null)
            ? $trackActivity[ErpOrderStatusService::TRACK_SERIALIZATION]
            : [];

        foreach ([
            $serializationActivity['updated_at'] ?? null,
            $order['serialization_pending_at'] ?? null,
            $order['picked_up_at'] ?? null,
            $order['updated_at'] ?? null,
            $order['created_at'] ?? null,
        ] as $raw) {
            if ($raw === null || $raw === '') {
                continue;
            }
            try {
                return Carbon::parse($raw)->getTimestampMs();
            } catch (\Throwable) {
                continue;
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $order
     */
    private function latestDockActivityMs(array $order): ?int
    {
        $trackActivity = is_array($order['track_activity'] ?? null) ? $order['track_activity'] : [];
        $serializationActivity = is_array($trackActivity[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null)
            ? $trackActivity[ErpOrderStatusService::TRACK_SERIALIZATION]
            : [];
        $scheduledActivity = is_array($trackActivity[ErpOrderStatusService::TRACK_SCHEDULED] ?? null)
            ? $trackActivity[ErpOrderStatusService::TRACK_SCHEDULED]
            : [];

        $latest = 0;
        foreach ([
            $serializationActivity['updated_at'] ?? null,
            $scheduledActivity['updated_at'] ?? null,
            $order['serialization_pending_at'] ?? null,
            $order['picked_up_at'] ?? null,
            $order['updated_at'] ?? null,
        ] as $raw) {
            if ($raw === null || $raw === '') {
                continue;
            }
            try {
                $latest = max($latest, Carbon::parse($raw)->getTimestampMs());
            } catch (\Throwable) {
                continue;
            }
        }

        return $latest > 0 ? $latest : null;
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     * @param  list<array<string, mixed>>  $scheduledRows
     * @return list<array<string, mixed>>
     */
    private function buildStalledRows(array $orders, array $scheduledRows, int $nowMs): array
    {
        $candidates = [
            ...array_map(
                fn (array $order) => ['order' => $order, 'stage' => 'dock_received', 'stage_label' => 'Dock Received'],
                array_values(array_filter($scheduledRows, fn (array $order) => trim((string) ($order['picked_up_at'] ?? '')) !== '')),
            ),
            ...array_map(
                fn (array $order) => ['order' => $order, 'stage' => 'pending_processing', 'stage_label' => 'Pending Processing'],
                array_values(array_filter(
                    $orders,
                    fn (array $order) => $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationPending->value),
                )),
            ),
            ...array_map(
                fn (array $order) => ['order' => $order, 'stage' => 'in_progress', 'stage_label' => 'Sorting In Progress'],
                array_values(array_filter(
                    $orders,
                    fn (array $order) => $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationInProgress->value),
                )),
            ),
        ];

        $rows = [];
        foreach ($candidates as $entry) {
            $order = $entry['order'];
            $lastActivityMs = $this->latestDockActivityMs($order);
            if ($lastActivityMs === null) {
                continue;
            }
            $businessHours = UsBusinessHours::between($lastActivityMs, $nowMs);
            if ($businessHours < UsBusinessHours::STALLED_THRESHOLD_HOURS) {
                continue;
            }
            $rows[] = [
                ...$this->mapOrderRow($order),
                'stage' => $entry['stage'],
                'stage_label' => $entry['stage_label'],
                'last_activity_ms' => $lastActivityMs,
                'business_hours' => $businessHours,
            ];
        }

        usort($rows, fn (array $left, array $right) => ($right['business_hours'] ?? 0) <=> ($left['business_hours'] ?? 0));

        return $rows;
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     * @return list<array<string, mixed>>
     */
    private function buildDataQualityRows(array $orders): array
    {
        $rows = [];
        foreach ($orders as $order) {
            $missing = (int) ($order['missing_next_step_count'] ?? 0);
            if ($missing <= 0) {
                continue;
            }
            if (! $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationPending->value)
                && ! $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationInProgress->value)) {
                continue;
            }

            $stage = $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationPending->value)
                ? 'pending_processing'
                : 'in_progress';

            $rows[] = [
                ...$this->mapOrderRow($order),
                'stage' => $stage,
                'issues' => [
                    $missing.' next '.($missing === 1 ? 'step' : 'steps').' missing',
                ],
            ];
        }

        usort($rows, fn (array $left, array $right) => $this->compareOrdersNewestFirst(
            ['id' => $left['id'], 'updated_at' => null, 'created_at' => null],
            ['id' => $right['id'], 'updated_at' => null, 'created_at' => null],
        ));

        return $rows;
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     * @return list<array<string, mixed>>
     */
    private function buildAgingRows(array $orders, int $nowMs): array
    {
        $rows = [];
        foreach ($orders as $order) {
            $isPending = $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationPending->value);
            $isInProgress = $this->orderMatchesSerializationStatus($order, ErpOrderStatus::SerializationInProgress->value);
            if (! $isPending && ! $isInProgress) {
                continue;
            }

            $startedMs = $this->parseDockWorkStartedMs($order);
            if ($startedMs === null || ($nowMs - $startedMs) <= self::STALE_WORK_SECONDS) {
                continue;
            }

            $ageDays = max(0, (int) floor(($nowMs - $startedMs) / (24 * 60 * 60 * 1000)));
            $stage = $isPending ? 'pending' : 'in_progress';
            $rows[] = [
                ...$this->mapOrderRow($order),
                'stage' => $stage,
                'stage_label' => $stage === 'pending' ? 'Pending' : 'In progress',
                'started_ms' => $startedMs,
                'age_days' => $ageDays,
            ];
        }

        usort($rows, fn (array $left, array $right) => ($left['started_ms'] ?? $nowMs) <=> ($right['started_ms'] ?? $nowMs));

        return $rows;
    }
}
