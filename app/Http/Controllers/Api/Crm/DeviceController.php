<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\ErpOrder;
use App\Models\Crm\InventoryType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceController extends Controller
{
    /**
     * Paginated listing of all devices with optional device_type filter.
     */
    public function index(Request $request): JsonResponse
    {
        $deviceType = trim((string) $request->input('device_type', ''));
        $dataClassification = trim((string) $request->input('data_classification', ''));
        if (! in_array($dataClassification, ['data_bearing', 'non_data_bearing'], true)) {
            $dataClassification = '';
        }
        $search = mb_strtolower(trim((string) $request->input('search', '')));
        $companyId = $request->filled('company_id') ? (int) $request->input('company_id') : null;
        $perPage = max(1, min((int) $request->input('per_page', 50), 200));
        $page = max(1, (int) $request->input('page', 1));
        $offset = ($page - 1) * $perPage;

        $items = [];
        $total = 0;
        $classificationByType = InventoryType::query()
            ->whereNull('deleted_at')
            ->pluck('data_classification', 'name')
            ->mapWithKeys(fn ($classification, $name) => [mb_strtolower(trim((string) $name)) => (string) $classification])
            ->all();

        ErpOrder::query()
            ->with('company:id,name')
            ->select([
                'id',
                'company_id',
                'source_order_id',
                'title',
                'status',
                'crm_payload_json',
                'created_at',
                'updated_at',
            ])
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->whereNotNull('crm_payload_json')
            ->lazyByIdDesc(100, 'id')
            ->each(function (ErpOrder $order) use (&$items, &$total, $offset, $perPage, $deviceType, $dataClassification, $search, $classificationByType): void {
                foreach ($this->summaryRowsFromOrder($order, $classificationByType) as $row) {
                    if ($deviceType !== '' && (string) ($row['device_type'] ?? '') !== $deviceType) {
                        continue;
                    }

                    if ($dataClassification !== '' && (string) ($row['data_classification'] ?? '') !== $dataClassification) {
                        continue;
                    }

                    if ($search !== '' && ! $this->rowMatchesSearch($row, $search)) {
                        continue;
                    }

                    if ($total >= $offset && count($items) < $perPage) {
                        $items[] = $row;
                    }

                    $total++;
                }
            });

        return response()->json([
            'data' => $items,
            'meta' => [
                'current_page' => $page,
                'per_page'     => $perPage,
                'total'        => $total,
                'last_page'    => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function summaryRowsFromOrder(ErpOrder $order, array $classificationByType): array
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);
        $rows = [];

        foreach ($devices as $deviceIndex => $device) {
            if (! is_array($device)) {
                continue;
            }

            $summaries = $device['summaries'] ?? null;
            if (is_array($summaries) && $summaries !== []) {
                $summaryRows = array_values(array_filter($summaries, fn ($summary) => is_array($summary)));
            } else {
                $summary = (array) ($device['summary'] ?? []);
                $summaryRows = $summary === [] ? [] : [$summary];
            }

            foreach ($summaryRows as $summaryIndex => $summary) {
                $summary = (array) $summary;
                if (! $this->hasSummarySignal($device, $summary)) {
                    continue;
                }

                $deviceType = $this->str($summary, 'device_type') ?: $this->str($device, 'inventory_type');
                $dataClassification = $this->dataClassificationForType($deviceType, $classificationByType);
                $rows[] = [
                    'id' => $order->id . ':' . $deviceIndex . ':' . $summaryIndex,
                    'erp_order_id' => (int) $order->id,
                    'company_id' => (int) $order->company_id,
                    'source_order_id' => $this->str($summary, 'order_id') ?: (string) ($order->source_order_id ?? ''),
                    'device_type' => $deviceType,
                    'data_classification' => $dataClassification,
                    'serial_number' => $this->str($summary, 'serial_number'),
                    'model_type' => $this->str($summary, 'model_type'),
                    'part_number' => $this->str($summary, 'part_number'),
                    'location' => $this->str($summary, 'location'),
                    'processor' => $this->str($summary, 'processor'),
                    'gpu' => $this->str($summary, 'gpu'),
                    'ram' => $this->str($summary, 'ram'),
                    'storage' => $this->str($summary, 'storage'),
                    'os' => $this->str($summary, 'os'),
                    'battery_health' => $this->str($summary, 'battery_health'),
                    'display' => $this->str($summary, 'display'),
                    'touch' => $this->str($summary, 'touch'),
                    'cosmetic_condition_grade' => $this->str($summary, 'cosmetic_condition_grade'),
                    'notes' => $this->str($summary, 'notes'),
                    'data_wipe_enabled' => $this->bool($summary['data_wipe_enabled'] ?? false),
                    'data_wipe_calendar' => $this->str($summary, 'data_wipe_calendar'),
                    'hdd_model' => $this->str($summary, 'hdd_model'),
                    'hdd_serial_number' => $this->str($summary, 'hdd_serial_number'),
                    'secondary_hdd_model' => $this->str($summary, 'secondary_hdd_model'),
                    'secondary_hdd_serial_number' => $this->str($summary, 'secondary_hdd_serial_number'),
                    'next_step' => $this->str($summary, 'next_step'),
                    'created_at' => optional($order->created_at)->toIso8601String(),
                    'updated_at' => optional($order->updated_at)->toIso8601String(),
                    'order' => [
                        'id' => (int) $order->id,
                        'source_order_id' => (string) ($order->source_order_id ?? ''),
                        'title' => (string) ($order->title ?? ''),
                        'status' => $order->status?->value ?? '',
                    ],
                    'company' => $order->company ? [
                        'id' => (int) $order->company->id,
                        'name' => (string) $order->company->name,
                    ] : null,
                ];
            }
        }

        return $rows;
    }

    private function dataClassificationForType(?string $deviceType, array $classificationByType): string
    {
        $key = mb_strtolower(trim((string) $deviceType));
        if ($key === '') {
            return 'non_data_bearing';
        }

        return $classificationByType[$key] ?? 'non_data_bearing';
    }

    private function hasSummarySignal(array $device, array $summary): bool
    {
        foreach ([
            'order_id',
            'location',
            'part_number',
            'device_type',
            'serial_number',
            'model_type',
            'processor',
            'gpu',
            'ram',
            'storage',
            'os',
            'battery_health',
            'display',
            'touch',
            'cosmetic_condition_grade',
            'notes',
            'next_step',
        ] as $key) {
            if ($this->str($summary, $key) !== null) {
                return true;
            }
        }

        return $this->str($device, 'inventory_type') !== null
            || $this->str($device, 'inventory_number') !== null;
    }

    private function rowMatchesSearch(array $row, string $search): bool
    {
        foreach ([
            'source_order_id',
            'device_type',
            'serial_number',
            'model_type',
            'part_number',
            'location',
            'processor',
            'gpu',
            'ram',
            'storage',
            'os',
            'battery_health',
            'display',
            'touch',
            'cosmetic_condition_grade',
            'notes',
            'data_wipe_calendar',
            'hdd_model',
            'hdd_serial_number',
            'secondary_hdd_model',
            'secondary_hdd_serial_number',
            'next_step',
        ] as $key) {
            if (str_contains(mb_strtolower((string) ($row[$key] ?? '')), $search)) {
                return true;
            }
        }

        $order = (array) ($row['order'] ?? []);
        $company = (array) ($row['company'] ?? []);

        return str_contains(mb_strtolower((string) ($order['source_order_id'] ?? '')), $search)
            || str_contains(mb_strtolower((string) ($order['title'] ?? '')), $search)
            || str_contains(mb_strtolower((string) ($company['name'] ?? '')), $search);
    }

    private function str(array $data, string $key): ?string
    {
        $value = $data[$key] ?? null;
        if ($value === null) {
            return null;
        }

        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }

    private function bool(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if (is_string($value)) {
            return in_array(strtolower(trim($value)), ['1', 'true', 'yes', 'y', 'on'], true);
        }

        return ! empty($value);
    }
}
