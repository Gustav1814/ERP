<?php

namespace App\Services\Crm;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReportQueryService
{
    private const DATASETS = ['orders', 'devices', 'rough_inventory'];

    private const BLANK = '__blank__';

    /**
     * @param  array<int, array<string, mixed>>  $filters
     * @return array{records: array<int, array<string, mixed>>, total: int, generated_at: string}
     */
    public function query(string $dataset, array $filters = [], string $view = 'equipment_type'): array
    {
        if (! in_array($dataset, self::DATASETS, true)) {
            return ['records' => [], 'total' => 0, 'generated_at' => now()->toISOString()];
        }

        $filters = array_map(function (array $filter) use ($dataset): array {
            return [
                'dataset' => $dataset,
                'fieldId' => (string) ($filter['fieldId'] ?? ''),
                'operator' => (string) ($filter['operator'] ?? 'equals'),
                'value' => (string) ($filter['value'] ?? ''),
            ];
        }, $filters);

        if ($dataset === 'orders') {
            $view = $view === 'order' ? 'order' : 'equipment_type';
            [$orderFilters, $summaryFilters] = $this->partitionOrderQueryFilters($filters);
            $filteredOrders = $this->applyFilters($this->baseOrderRecords(), $orderFilters);
            $orderIds = array_values(array_unique(array_map(
                fn (array $record): int => (int) ($record['__order_id'] ?? 0),
                $filteredOrders,
            )));

            if ($view === 'order') {
                $orderIds = $this->restrictOrderIdsForAggregateFilters($orderIds, $summaryFilters);
            }

            if ($view === 'order') {
                $records = $this->orderDetailRecords($filteredOrders, $orderIds);
            } else {
                $records = $this->inventoryTypeSummaryRecords($orderIds);
            }

            $filtered = $this->applyFilters($records, $summaryFilters);
        } else {
            $records = match ($dataset) {
                'devices' => $this->deviceRecords(),
                'rough_inventory' => $this->roughInventoryRecords(),
                default => [],
            };

            $filtered = $this->applyFilters($records, $filters);
        }

        return [
            'records' => $filtered,
            'total' => count($filtered),
            'generated_at' => now()->toISOString(),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $filters
     * @return array<int, string>
     */
    public function filterOptions(string $dataset, string $fieldId, array $filters = [], int $limit = 200, string $view = 'equipment_type'): array
    {
        if (! in_array($dataset, self::DATASETS, true) || ! $this->isAllowedField($dataset, $fieldId)) {
            return [];
        }

        $peerFilters = array_values(array_filter($filters, fn (array $filter): bool => ($filter['fieldId'] ?? '') !== $fieldId));

        if ($dataset === 'orders') {
            $view = $view === 'order' ? 'order' : 'equipment_type';
            [$orderFilters, $summaryFilters] = $this->partitionOrderQueryFilters($peerFilters);
            $filteredOrders = $this->applyFilters($this->baseOrderRecords(), $orderFilters);
            $orderIds = array_values(array_unique(array_map(
                fn (array $record): int => (int) ($record['__order_id'] ?? 0),
                $filteredOrders,
            )));

            if ($view === 'order') {
                $orderIds = $this->restrictOrderIdsForAggregateFilters($orderIds, $summaryFilters);
            }

            if ($this->isOrderLevelField($fieldId)) {
                $records = array_values(array_filter(
                    $filteredOrders,
                    fn (array $record): bool => in_array((int) ($record['__order_id'] ?? 0), $orderIds, true),
                ));
            } elseif ($view === 'order') {
                $records = $this->orderDetailRecords($filteredOrders, $orderIds);
            } else {
                $records = $this->inventoryTypeSummaryRecords($orderIds);
            }
        } else {
            $records = match ($dataset) {
                'devices' => $this->deviceRecords(),
                'rough_inventory' => $this->roughInventoryRecords(),
                default => [],
            };

            $records = $this->applyFilters($records, $peerFilters);
        }

        $filtered = $records;

        $values = array_map(fn (array $record): string => $this->canonicalValue($record, $fieldId), $filtered);
        $hasBlank = in_array('', $values, true);
        $distinct = array_values(array_unique(array_filter($values, fn (string $value): bool => $value !== '')));
        sort($distinct, SORT_NATURAL | SORT_FLAG_CASE);
        $options = $hasBlank ? [self::BLANK, ...$distinct] : $distinct;

        return array_slice($options, 0, max(1, min($limit, 500)));
    }

    /**
     * @return array<int, array<string, string>>
     */
    private function orderStatusMap(array $orderIds): array
    {
        if ($orderIds === [] || ! Schema::hasTable('erp_order_status_tracks')) {
            return [];
        }

        $map = [];
        $rows = DB::table('erp_order_status_tracks')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'track', 'status'])
            ->get();

        foreach ($rows as $row) {
            $orderId = (int) $row->erp_order_id;
            $status = trim((string) ($row->status ?? ''));
            if ($status === '') {
                continue;
            }
            $map[$orderId][(string) $row->track] = $status;
        }

        return $map;
    }

    /**
     * @return array<int, array<int, string>>
     */
    private function orderServicesMap(array $orderIds): array
    {
        if ($orderIds === []) {
            return [];
        }

        /** @var array<int, array<int, string>> $map */
        $map = [];

        if (Schema::hasTable('erp_order_manual_services')) {
            $rows = DB::table('erp_order_manual_services')
                ->whereIn('erp_order_id', $orderIds)
                ->where('service_type', 'service')
                ->orderBy('service_name')
                ->select(['erp_order_id', 'service_name'])
                ->get();

            foreach ($rows as $row) {
                $orderId = (int) $row->erp_order_id;
                $name = trim((string) ($row->service_name ?? ''));
                if ($name === '') {
                    continue;
                }
                $map[$orderId][] = $name;
            }
        }

        if (Schema::hasTable('erp_order_flat_payloads')) {
            $fallbackRows = DB::table('erp_order_flat_payloads')
                ->whereIn('erp_order_id', $orderIds)
                ->select(['erp_order_id', 'manual_services_text'])
                ->get();

            foreach ($fallbackRows as $row) {
                $orderId = (int) $row->erp_order_id;
                if (($map[$orderId] ?? []) !== []) {
                    continue;
                }

                $labels = $this->serviceLabelsFromText($row->manual_services_text ?? '');
                if ($labels !== []) {
                    $map[$orderId] = $labels;
                }
            }
        }

        foreach ($map as $orderId => $labels) {
            $map[$orderId] = array_values(array_unique($labels));
        }

        return $map;
    }

    /**
     * @return array<int, string>
     */
    private function serviceLabelsFromText(mixed $value): array
    {
        $raw = trim((string) ($value ?? ''));
        if ($raw === '') {
            return [];
        }

        $parts = preg_split('/[,;|]/', $raw) ?: [];
        $labels = [];
        foreach ($parts as $part) {
            $label = trim((string) $part);
            if ($label !== '') {
                $labels[] = $label;
            }
        }

        return array_values(array_unique($labels));
    }

    /**
     * @param  array<string, string>  $statuses
     * @return array<string, string>
     */
    private function labeledWorkflowStatuses(array $statuses): array
    {
        return [
            'scheduled_status' => $this->statusLabel($statuses['scheduled'] ?? ''),
            'serialization_status' => $this->statusLabel($statuses['serialization'] ?? ''),
            'inbound_asset_processing_status' => $this->inboundAssetProcessingStatusLabel($statuses),
            'itad_serialization_status' => $this->statusLabel($statuses['itad_serialization'] ?? ''),
            'data_wipe_status' => $this->statusLabel($statuses['data_wipe'] ?? ''),
            'physical_destruction_status' => $this->statusLabel($statuses['physical_destruction'] ?? ''),
            'buyback_status' => $this->statusLabel($statuses['buyback'] ?? ''),
        ];
    }

    /**
     * @param  array<string, string>  $statuses
     */
    private function inboundAssetProcessingStatusLabel(array $statuses): string
    {
        $serialization = trim((string) ($statuses['serialization'] ?? ''));

        if (! in_array($serialization, ['serialization_pending', 'serialization_in_progress', 'serialization_completed'], true)) {
            return 'Dock Received';
        }

        return match ($serialization) {
            'serialization_pending' => 'Pending Processing',
            'serialization_in_progress' => 'Sorting In Progress',
            'serialization_completed' => 'Sorting Complete - Move to Serialization',
            default => $this->statusLabel($serialization),
        };
    }

    /**
     * @param  array<int, array<string, mixed>>  $filters
     * @return array{0: array<int, array<string, mixed>>, 1: array<int, array<string, mixed>>}
     */
    private function partitionOrderQueryFilters(array $filters): array
    {
        $orderFilters = [];
        $summaryFilters = [];

        foreach ($filters as $filter) {
            if ($this->isOrderLevelField((string) ($filter['fieldId'] ?? ''))) {
                $orderFilters[] = $filter;
            } else {
                $summaryFilters[] = $filter;
            }
        }

        return [$orderFilters, $summaryFilters];
    }

    private function isOrderLevelField(string $fieldId): bool
    {
        return in_array($fieldId, [
            'company_name', 'source_order_id', 'title', 'status', 'scheduled_status', 'serialization_status',
            'inbound_asset_processing_status', 'itad_serialization_status', 'data_wipe_status', 'physical_destruction_status', 'buyback_status',
            'services',
            'pickup_date', 'pickup_month', 'start_date', 'created_date', 'updated_date', 'picked_up_date',
            'serialization_pending_date', 'marketplace_pushed_date', 'estimate_value', 'pickup_cost', 'net_estimate_value',
        ], true);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function baseOrderRecords(): array
    {
        if (! Schema::hasTable('erp_orders')) {
            return [];
        }

        $rows = DB::table('erp_orders as orders')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->select([
                'orders.id',
                'orders.source_order_id',
                'orders.title',
                'orders.status',
                'orders.pickup_date',
                'orders.start_date',
                'orders.created_at',
                'orders.updated_at',
                'orders.picked_up_at',
                'orders.serialization_pending_at',
                'orders.marketplace_pushed_at',
                'orders.estimate_value',
                'orders.pickup_cost',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->orderByRaw('orders.pickup_date IS NULL')
            ->orderByDesc('orders.pickup_date')
            ->orderByDesc('orders.id')
            ->limit(5000)
            ->get();

        $statusMap = $this->orderStatusMap($rows->pluck('id')->map(fn ($id) => (int) $id)->all());
        $servicesMap = $this->orderServicesMap($rows->pluck('id')->map(fn ($id) => (int) $id)->all());

        return $rows
            ->map(function ($row) use ($statusMap, $servicesMap) {
                $workflow = $this->labeledWorkflowStatuses($statusMap[(int) $row->id] ?? []);

                return [
                    '__dataset' => 'orders',
                    '__company_id' => (int) ($row->company_id ?? 0),
                    '__order_id' => (int) $row->id,
                    '__device_count' => 0,
                    '__rough_quantity' => 0,
                    'company_id' => (int) ($row->company_id ?? 0),
                    'company_name' => (string) ($row->company_name ?? ''),
                    'order_internal_id' => (int) $row->id,
                    'source_order_id' => (string) ($row->source_order_id ?? ''),
                    'title' => (string) ($row->title ?? ''),
                    'status' => $this->statusLabel($row->status),
                    ...$workflow,
                    'services' => implode(' | ', $servicesMap[(int) $row->id] ?? []),
                    'pickup_date' => $this->dateOnly($row->pickup_date),
                    'pickup_month' => $this->monthOnly($row->pickup_date),
                    'start_date' => $this->dateOnly($row->start_date),
                    'created_date' => $this->dateOnly($row->created_at),
                    'updated_date' => $this->dateOnly($row->updated_at),
                    'picked_up_date' => $this->dateOnly($row->picked_up_at),
                    'serialization_pending_date' => $this->dateOnly($row->serialization_pending_at),
                    'marketplace_pushed_date' => $this->dateOnly($row->marketplace_pushed_at),
                    'estimate_value' => (float) ($row->estimate_value ?? 0),
                    'pickup_cost' => (float) ($row->pickup_cost ?? 0),
                    'net_estimate_value' => (float) ($row->estimate_value ?? 0) - (float) ($row->pickup_cost ?? 0),
                ];
            })
            ->all();
    }

    /**
     * @param  array<int, int>  $orderIds
     * @return array<int, array<string, mixed>>
     */
    private function inventoryTypeSummaryRecords(array $orderIds): array
    {
        if ($orderIds === []) {
            return [];
        }

        /** @var array<string, array{inventory_type: string, rough_count: int, summary_count: int, order_ids: array<int, bool>}> $buckets */
        $buckets = [];

        if (Schema::hasTable('erp_order_rough_summary_lines')) {
            $roughRows = DB::table('erp_order_rough_summary_lines')
                ->whereIn('erp_order_id', $orderIds)
                ->select(['erp_order_id', 'device_type', 'count'])
                ->get();

            foreach ($roughRows as $row) {
                [$key, $label] = $this->inventoryTypeKey($row->device_type ?? '');
                if ($key === '') {
                    continue;
                }

                if (! isset($buckets[$key])) {
                    $buckets[$key] = [
                        'inventory_type' => $label,
                        'rough_count' => 0,
                        'summary_count' => 0,
                        'order_ids' => [],
                    ];
                }

                $buckets[$key]['rough_count'] += $this->parseRoughQuantity($row->count ?? '');
                $buckets[$key]['order_ids'][(int) $row->erp_order_id] = true;
            }
        }

        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            $summaryRows = DB::table('erp_order_inventory_summary_rows')
                ->whereIn('erp_order_id', $orderIds)
                ->select(['erp_order_id', 'inventory_type'])
                ->get();

            foreach ($summaryRows as $row) {
                [$key, $label] = $this->inventoryTypeKey($row->inventory_type ?? '');
                if ($key === '') {
                    continue;
                }

                if (! isset($buckets[$key])) {
                    $buckets[$key] = [
                        'inventory_type' => $label,
                        'rough_count' => 0,
                        'summary_count' => 0,
                        'order_ids' => [],
                    ];
                }

                $buckets[$key]['summary_count'] += 1;
                $buckets[$key]['order_ids'][(int) $row->erp_order_id] = true;
            }
        }

        $records = [];
        foreach ($buckets as $bucket) {
            $records[] = [
                '__dataset' => 'orders',
                '__company_id' => 0,
                '__order_id' => 0,
                '__device_count' => 0,
                '__rough_quantity' => $bucket['rough_count'],
                'inventory_type' => $bucket['inventory_type'],
                'rough_count' => $bucket['rough_count'],
                'summary_count' => $bucket['summary_count'],
                'order_count' => count($bucket['order_ids']),
            ];
        }

        usort($records, fn (array $left, array $right): int => strnatcasecmp(
            (string) ($left['inventory_type'] ?? ''),
            (string) ($right['inventory_type'] ?? ''),
        ));

        return $records;
    }

    /**
     * @param  array<int, array<string, mixed>>  $filteredOrders
     * @param  array<int, int>  $orderIds
     * @return array<int, array<string, mixed>>
     */
    private function orderDetailRecords(array $filteredOrders, array $orderIds): array
    {
        if ($orderIds === []) {
            return [];
        }

        $allowed = array_fill_keys($orderIds, true);
        $stats = $this->orderInventoryStatsMap($orderIds);
        $records = [];

        foreach ($filteredOrders as $order) {
            $orderId = (int) ($order['__order_id'] ?? 0);
            if ($orderId <= 0 || ! isset($allowed[$orderId])) {
                continue;
            }

            if (trim((string) ($order['source_order_id'] ?? '')) === '') {
                continue;
            }

            $stat = $stats[$orderId] ?? ['rough_count' => 0, 'summary_count' => 0, 'equipment_types' => ''];
            $records[] = [
                ...$order,
                'rough_count' => $stat['rough_count'],
                'summary_count' => $stat['summary_count'],
                'equipment_types' => $stat['equipment_types'],
            ];
        }

        return $records;
    }

    /**
     * @param  array<int, int>  $orderIds
     * @return array<int, array{rough_count: int, summary_count: int, equipment_types: string}>
     */
    private function orderInventoryStatsMap(array $orderIds): array
    {
        /** @var array<int, array{rough_count: int, summary_count: int, types: array<string, string>}> $stats */
        $stats = [];

        foreach ($orderIds as $orderId) {
            $stats[(int) $orderId] = ['rough_count' => 0, 'summary_count' => 0, 'types' => []];
        }

        if (Schema::hasTable('erp_order_rough_summary_lines')) {
            $roughRows = DB::table('erp_order_rough_summary_lines')
                ->whereIn('erp_order_id', $orderIds)
                ->select(['erp_order_id', 'device_type', 'count'])
                ->get();

            foreach ($roughRows as $row) {
                $orderId = (int) $row->erp_order_id;
                if (! isset($stats[$orderId])) {
                    continue;
                }

                [$key, $label] = $this->inventoryTypeKey($row->device_type ?? '');
                if ($key === '') {
                    continue;
                }

                $stats[$orderId]['rough_count'] += $this->parseRoughQuantity($row->count ?? '');
                $stats[$orderId]['types'][$key] = $label;
            }
        }

        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            $summaryRows = DB::table('erp_order_inventory_summary_rows')
                ->whereIn('erp_order_id', $orderIds)
                ->select(['erp_order_id', 'inventory_type'])
                ->get();

            foreach ($summaryRows as $row) {
                $orderId = (int) $row->erp_order_id;
                if (! isset($stats[$orderId])) {
                    continue;
                }

                [$key, $label] = $this->inventoryTypeKey($row->inventory_type ?? '');
                if ($key === '') {
                    continue;
                }

                $stats[$orderId]['summary_count'] += 1;
                $stats[$orderId]['types'][$key] = $label;
            }
        }

        $formatted = [];
        foreach ($stats as $orderId => $stat) {
            $labels = array_values($stat['types']);
            sort($labels, SORT_NATURAL | SORT_FLAG_CASE);
            $formatted[$orderId] = [
                'rough_count' => $stat['rough_count'],
                'summary_count' => $stat['summary_count'],
                'equipment_types' => implode(', ', $labels),
            ];
        }

        return $formatted;
    }

    /**
     * @param  array<int, int>  $orderIds
     * @param  array<int, array<string, mixed>>  $aggregateFilters
     * @return array<int, int>
     */
    private function restrictOrderIdsForAggregateFilters(array $orderIds, array $aggregateFilters): array
    {
        foreach ($aggregateFilters as $filter) {
            if ((string) ($filter['fieldId'] ?? '') !== 'inventory_type') {
                continue;
            }

            $value = trim((string) ($filter['value'] ?? ''));
            if ($value === '') {
                continue;
            }

            $orderIds = $this->orderIdsMatchingInventoryType($orderIds, $filter);
        }

        return $orderIds;
    }

    /**
     * @param  array<int, int>  $orderIds
     * @param  array<string, mixed>  $filter
     * @return array<int, int>
     */
    private function orderIdsMatchingInventoryType(array $orderIds, array $filter): array
    {
        if ($orderIds === []) {
            return [];
        }

        $value = trim((string) ($filter['value'] ?? ''));
        if ($value === self::BLANK) {
            return array_values(array_filter(
                $orderIds,
                fn (int $orderId): bool => ! $this->orderHasAnyInventoryType($orderId),
            ));
        }

        [$key] = $this->inventoryTypeKey($value);
        if ($key === '') {
            return [];
        }

        $operator = (string) ($filter['operator'] ?? 'equals');
        if ($operator === 'not_equals') {
            return array_values(array_filter(
                $orderIds,
                fn (int $orderId): bool => ! $this->orderHasInventoryTypeKey($orderId, $key),
            ));
        }

        return array_values(array_filter(
            $orderIds,
            fn (int $orderId): bool => $this->orderHasInventoryTypeKey($orderId, $key),
        ));
    }

    private function orderHasInventoryTypeKey(int $orderId, string $key): bool
    {
        if ($key === '') {
            return ! $this->orderHasAnyInventoryType($orderId);
        }

        if (Schema::hasTable('erp_order_rough_summary_lines')) {
            $roughMatches = DB::table('erp_order_rough_summary_lines')
                ->where('erp_order_id', $orderId)
                ->get(['device_type'])
                ->contains(fn ($row): bool => $this->inventoryTypeKey($row->device_type ?? '')[0] === $key);

            if ($roughMatches) {
                return true;
            }
        }

        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            return DB::table('erp_order_inventory_summary_rows')
                ->where('erp_order_id', $orderId)
                ->get(['inventory_type'])
                ->contains(fn ($row): bool => $this->inventoryTypeKey($row->inventory_type ?? '')[0] === $key);
        }

        return false;
    }

    private function orderHasAnyInventoryType(int $orderId): bool
    {
        if (Schema::hasTable('erp_order_rough_summary_lines')) {
            $hasRough = DB::table('erp_order_rough_summary_lines')
                ->where('erp_order_id', $orderId)
                ->whereRaw("TRIM(COALESCE(device_type, '')) <> ''")
                ->exists();

            if ($hasRough) {
                return true;
            }
        }

        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            return DB::table('erp_order_inventory_summary_rows')
                ->where('erp_order_id', $orderId)
                ->whereRaw("TRIM(COALESCE(inventory_type, '')) <> ''")
                ->exists();
        }

        return false;
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function inventoryTypeKey(mixed $value): array
    {
        $label = trim((string) ($value ?? ''));
        if ($label === '') {
            return ['', ''];
        }

        return [strtolower($label), $label];
    }

    private function parseRoughQuantity(mixed $value): int
    {
        $digits = preg_replace('/\D+/', '', (string) ($value ?? ''));

        return $digits !== '' ? (int) $digits : 0;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function deviceRecords(): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $rows = DB::table('erp_order_inventory_summary_rows as rows')
            ->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'rows.company_id')
            ->whereNull('orders.deleted_at')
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
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->orderByDesc('orders.pickup_date')
            ->orderByDesc('rows.id')
            ->limit(5000)
            ->get();

        $statusMap = $this->orderStatusMap($rows->pluck('erp_order_id')->map(fn ($id) => (int) $id)->all());

        return $rows
            ->map(function ($row) use ($statusMap) {
                $workflow = $this->labeledWorkflowStatuses($statusMap[(int) $row->erp_order_id] ?? []);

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
                    'pickup_date' => $this->dateOnly($row->pickup_date),
                    'pickup_month' => $this->monthOnly($row->pickup_date),
                    'serialization_status' => $workflow['serialization_status'],
                    'scheduled_status' => $workflow['scheduled_status'],
                    'itad_serialization_status' => $workflow['itad_serialization_status'],
                    'data_wipe_status' => $workflow['data_wipe_status'],
                    'created_date' => $this->dateOnly($row->created_at),
                ];
            })
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function roughInventoryRecords(): array
    {
        if (! Schema::hasTable('erp_order_rough_summary_lines')) {
            return [];
        }

        $rows = DB::table('erp_order_rough_summary_lines as lines')
            ->join('erp_orders as orders', 'orders.id', '=', 'lines.erp_order_id')
            ->leftJoin('companies', 'companies.id', '=', 'orders.company_id')
            ->whereNull('orders.deleted_at')
            ->select([
                'lines.id',
                'lines.erp_order_id',
                'lines.line_index',
                'lines.device_type',
                'lines.count',
                'lines.weight_lbs',
                'lines.weight_mode',
                'orders.source_order_id',
                'orders.pickup_date',
                'companies.id as company_id',
                'companies.name as company_name',
            ])
            ->orderByDesc('orders.pickup_date')
            ->orderByDesc('lines.id')
            ->limit(5000)
            ->get();

        $statusMap = $this->orderStatusMap($rows->pluck('erp_order_id')->map(fn ($id) => (int) $id)->all());

        return $rows
            ->map(function ($row) use ($statusMap) {
                $workflow = $this->labeledWorkflowStatuses($statusMap[(int) $row->erp_order_id] ?? []);
                $quantity = (int) preg_replace('/\D+/', '', (string) ($row->count ?? '0'));

                return [
                    '__dataset' => 'rough_inventory',
                    '__company_id' => (int) ($row->company_id ?? 0),
                    '__order_id' => (int) ($row->erp_order_id ?? 0),
                    '__device_count' => 0,
                    '__rough_quantity' => $quantity,
                    'company_id' => (int) ($row->company_id ?? 0),
                    'company_name' => (string) ($row->company_name ?? ''),
                    'source_order_id' => (string) ($row->source_order_id ?? ''),
                    'rough_device_type' => (string) ($row->device_type ?? ''),
                    'rough_count_text' => (string) ($row->count ?? ''),
                    'rough_quantity' => $quantity,
                    'rough_weight_mode' => (string) ($row->weight_mode ?? ''),
                    'rough_manual_weight_lbs' => (float) ($row->weight_lbs ?? 0),
                    'pickup_date' => $this->dateOnly($row->pickup_date),
                    'pickup_month' => $this->monthOnly($row->pickup_date),
                    'serialization_status' => $workflow['serialization_status'],
                ];
            })
            ->all();
    }

    /**
     * @param  array<int, array<string, mixed>>  $records
     * @param  array<int, array<string, mixed>>  $filters
     * @return array<int, array<string, mixed>>
     */
    private function applyFilters(array $records, array $filters): array
    {
        $active = array_values(array_filter($filters, function (array $filter): bool {
            $value = trim((string) ($filter['value'] ?? ''));

            return $value !== '' && $this->isAllowedField((string) ($filter['dataset'] ?? ''), (string) ($filter['fieldId'] ?? ''));
        }));

        if ($active === []) {
            return $records;
        }

        return array_values(array_filter($records, function (array $record) use ($active): bool {
            foreach ($active as $filter) {
                if (! $this->matchesFilter($record, $filter)) {
                    return false;
                }
            }

            return true;
        }));
    }

    /**
     * @param  array<string, mixed>  $record
     * @param  array<string, mixed>  $filter
     */
    private function matchesFilter(array $record, array $filter): bool
    {
        $fieldId = (string) ($filter['fieldId'] ?? '');
        $operator = (string) ($filter['operator'] ?? 'equals');
        $value = trim((string) ($filter['value'] ?? ''));
        $fieldType = $this->fieldType($fieldId);

        if ($value === self::BLANK) {
            $isBlank = $this->canonicalValue($record, $fieldId) === '';

            return $operator === 'not_equals' ? ! $isBlank : $isBlank;
        }

        if ($fieldType === 'number') {
            $actual = (float) $this->canonicalValue($record, $fieldId);
            $expected = (float) $value;

            return match ($operator) {
                'not_equals' => $actual !== $expected,
                'greater_than' => $actual > $expected,
                'less_than' => $actual < $expected,
                default => $actual === $expected,
            };
        }

        $actual = strtolower($this->canonicalValue($record, $fieldId));
        $expected = strtolower($value);

        return match ($operator) {
            'one_of' => in_array($actual, array_map('strtolower', array_filter(array_map('trim', explode('|', $value)))), true),
            'not_equals' => $actual !== $expected,
            'contains' => str_contains($actual, $expected),
            'before' => $actual !== '' && $actual < $expected,
            'after' => $actual !== '' && $actual > $expected,
            'on_or_before' => $actual !== '' && $actual <= $expected,
            'on_or_after' => $actual !== '' && $actual >= $expected,
            default => $actual === $expected,
        };
    }

    private function isAllowedField(string $dataset, string $fieldId): bool
    {
        $allowed = match ($dataset) {
            'orders' => [
                'company_name', 'source_order_id', 'title', 'status', 'scheduled_status', 'serialization_status',
                'inbound_asset_processing_status', 'itad_serialization_status', 'data_wipe_status', 'physical_destruction_status', 'buyback_status',
                'services',
                'pickup_date', 'pickup_month', 'start_date', 'created_date', 'updated_date', 'picked_up_date',
                'serialization_pending_date', 'marketplace_pushed_date', 'estimate_value', 'pickup_cost', 'net_estimate_value',
                'inventory_type', 'rough_count', 'summary_count', 'order_count', 'equipment_types',
            ],
            'devices' => [
                'company_name', 'source_order_id', 'device_type', 'inventory_type', 'serial_number', 'model_type',
                'next_step', 'grade', 'device_order_id', 'pickup_date', 'pickup_month', 'serialization_status',
                'scheduled_status', 'itad_serialization_status', 'data_wipe_status', 'marketplace_status', 'created_date',
            ],
            'rough_inventory' => [
                'company_name', 'source_order_id', 'rough_device_type', 'rough_count_text', 'rough_quantity',
                'rough_weight_mode', 'pickup_date', 'pickup_month', 'serialization_status',
            ],
            default => [],
        };

        return in_array($fieldId, $allowed, true);
    }

    private function fieldType(string $fieldId): string
    {
        if (in_array($fieldId, ['estimate_value', 'pickup_cost', 'net_estimate_value', 'rough_quantity', 'rough_manual_weight_lbs', 'rough_count', 'summary_count', 'order_count'], true)) {
            return 'number';
        }

        if (str_contains($fieldId, '_date') || $fieldId === 'pickup_date' || $fieldId === 'pickup_month') {
            return 'date';
        }

        return 'text';
    }

    /**
     * @param  array<string, mixed>  $record
     */
    private function canonicalValue(array $record, string $fieldId): string
    {
        $value = $record[$fieldId] ?? '';

        return trim(is_scalar($value) ? (string) $value : '');
    }

    private function statusLabel(mixed $value): string
    {
        return str_replace('_', ' ', trim((string) ($value ?? '')));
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
