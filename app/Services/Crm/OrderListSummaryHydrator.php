<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Lightweight hydration for order list views (orders table, queues, scheduled).
 * Builds a compact `crm_payload_json` (services, statuses, inventory summary preview,
 * marketplace metrics) for each order using batched `whereIn` queries — no per-order N+1.
 *
 * The full order payload (serial numbers, test results, media) is loaded lazily per-order
 * via the order detail endpoint; list rows are flagged `list_summary_only = true`.
 */
class OrderListSummaryHydrator
{
    /**
     * @param  Collection<int, ErpOrder>  $orders
     */
    public static function hydrate(Collection $orders): void
    {
        $orders = $orders->filter(fn ($order) => $order instanceof ErpOrder)->values();
        $orderIds = $orders->pluck('id')->filter()->map(fn ($id) => (int) $id)->values();

        if ($orderIds->isEmpty()) {
            return;
        }

        $flatByOrder = DB::table('erp_order_flat_payloads')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'manual_services_text', 'manual_serialization_services_text',
                'manual_services_selection_locked', 'manual_services_selection_locked_at',
                'manual_services_selection_locked_by_id', 'manual_services_selection_locked_by_name',
                'manual_services_selection_locked_by_email',
                'manual_services_selection_updated_at', 'manual_services_selection_updated_by_id',
                'manual_services_selection_updated_by_name', 'manual_services_selection_updated_by_email',
                'order_title', 'order_status', 'order_quantity', 'order_type_of_equipment'])
            ->get()
            ->keyBy('erp_order_id');
        $manualServicesByOrder = DB::table('erp_order_manual_services')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'service_type', 'service_name', 'position'])
            ->orderBy('position')
            ->get()
            ->groupBy('erp_order_id');
        $statusRowsByOrder = DB::table('erp_order_status_tracks')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'track', 'status', 'updated_at_from_payload',
                'updated_by_id', 'updated_by_name', 'updated_by_email'])
            ->orderBy('track')
            ->get()
            ->groupBy('erp_order_id');
        $summaryMetrics = DB::table('erp_order_inventory_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->select(['erp_order_id', 'source_kind', 'inventory_type',
                'marketplace_pushed_at', 'marketplace_processed_at', 'pk_status',
                'marketplace_listing_status', 'marketplace_listed_type',
                'pulled', 'returned'])
            ->get()
            ->groupBy('erp_order_id');
        $inventoryByOrder = DB::table('erp_order_inventory_details')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'delivered_date', 'delivery_date', 'summary_layout', 'rough_summary_weight_mode'])
            ->get()
            ->keyBy('erp_order_id');
        $simpleRowsByOrder = DB::table('erp_order_simple_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'order_number', 'device_type', 'count', 'weight_lbs', 'row_index'])
            ->orderBy('row_index')
            ->get()
            ->groupBy('erp_order_id');
        $roughRowsByOrder = DB::table('erp_order_rough_summary_lines')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'device_type', 'count', 'weight_lbs', 'weight_mode', 'line_index'])
            ->orderBy('line_index')
            ->get()
            ->groupBy('erp_order_id');

        foreach ($orders as $order) {
            $orderId = (int) $order->id;
            $flat = $flatByOrder->get($orderId);
            $manualServices = $manualServicesByOrder->get($orderId, collect())->groupBy('service_type');
            $statusRows = $statusRowsByOrder->get($orderId, collect());
            $summaryRows = $summaryMetrics->get($orderId, collect());
            $inventory = $inventoryByOrder->get($orderId);
            $simpleRows = $simpleRowsByOrder->get($orderId, collect());
            $roughRows = $roughRowsByOrder->get($orderId, collect());

            $services = self::linesFromText($flat?->manual_services_text)
                ?: $manualServices->get('service', collect())->pluck('service_name')->values()->all();
            $serializationServices = self::linesFromText($flat?->manual_serialization_services_text)
                ?: $manualServices->get('serialization_service', collect())->pluck('service_name')->values()->all();

            $lockedAt = trim((string) ($flat?->manual_services_selection_locked_at ?? ''));
            $manual = [
                'services' => $services,
                'serialization_services' => $serializationServices,
            ];
            if ((bool) ($flat?->manual_services_selection_locked ?? false)) {
                $manual['services_selection_locked'] = true;
                $manual['services_selection_locked_at'] = $lockedAt;
                $manual['services_selection_locked_by'] = self::auditRecord(
                    $flat->manual_services_selection_locked_by_id,
                    $flat->manual_services_selection_locked_by_name,
                    $flat->manual_services_selection_locked_by_email,
                );
            }
            if ($flat?->manual_services_selection_updated_at) {
                $manual['services_selection_updated_at'] = $flat->manual_services_selection_updated_at;
                $manual['services_selection_updated_by'] = self::auditRecord(
                    $flat->manual_services_selection_updated_by_id,
                    $flat->manual_services_selection_updated_by_name,
                    $flat->manual_services_selection_updated_by_email,
                );
            }

            $deviceCount = 0;
            $devices = $summaryRows
                ->filter(fn ($row) => $row->source_kind === 'summary_table')
                ->map(function ($row) use (&$deviceCount) {
                    $deviceCount++;

                    return [
                        'id' => $deviceCount,
                        'inventory_type' => $row->inventory_type ?? '',
                        'summary' => [
                            'marketplace_pushed_at' => $row->marketplace_pushed_at ?? '',
                            'marketplace_processed_at' => $row->marketplace_processed_at ?? '',
                            'pk_status' => $row->pk_status ?? '',
                            'marketplace_listing_status' => $row->marketplace_listing_status ?? '',
                            'marketplace_listed_type' => $row->marketplace_listed_type ?? '',
                            'pulled' => (int) ($row->pulled ?? 0),
                            'returned' => (int) ($row->returned ?? 0),
                            'return_count' => (int) ($row->return_count ?? 0),
                        ],
                    ];
                })
                ->values()
                ->all();

            $roughLines = $roughRows
                ->map(fn ($row) => [
                    'device_type' => $row->device_type,
                    'count' => $row->count,
                    'weight_lbs' => $row->weight_lbs,
                    'weight_mode' => $row->weight_mode,
                ])
                ->values()
                ->all();
            $roughWeightMode = trim((string) ($inventory?->rough_summary_weight_mode ?? ''));
            $roughSummary = $roughLines !== [] ? [
                'weight_mode' => $roughWeightMode !== '' ? $roughWeightMode : 'settings',
                'lines' => $roughLines,
            ] : [];
            $simpleSummary = $simpleRows
                ->map(fn ($row) => [
                    'order_number' => $row->order_number,
                    'device_type' => $row->device_type,
                    'count' => $row->count,
                    'weight_lbs' => $row->weight_lbs,
                ])
                ->values()
                ->all();

            $currentStatuses = $statusRows
                ->mapWithKeys(fn ($row) => [(string) $row->track => $row->status])
                ->filter(fn ($status) => $status !== null && $status !== '')
                ->all();
            $currentStatusActivity = $statusRows
                ->mapWithKeys(fn ($row) => [
                    (string) $row->track => [
                        'status' => $row->status,
                        'updated_at' => $row->updated_at_from_payload,
                        'updated_by' => self::auditRecord(
                            $row->updated_by_id,
                            $row->updated_by_name,
                            $row->updated_by_email,
                        ),
                    ],
                ])
                ->all();

            $order->setAttribute('crm_payload_json', [
                'manual' => $manual,
                'order' => [
                    'title' => $flat?->order_title ?? $order->title,
                    'status' => $flat?->order_status ?? (string) ($order->status ?? ''),
                    'quantity' => $flat?->order_quantity ?? $order->quantity,
                    'type_of_equipment' => $flat?->order_type_of_equipment ?? $order->type_of_equipment,
                ],
                'inventory_detail' => [
                    'delivered_date' => $inventory?->delivered_date,
                    'delivery_date' => $inventory?->delivery_date,
                    'summary_layout' => $inventory?->summary_layout ?? '',
                    'rough_summary' => $roughSummary,
                    'simple_summary' => $simpleSummary,
                    'devices' => $devices,
                ],
                'current_status_activity' => $currentStatusActivity,
            ]);
            $order->setAttribute('pickup_photos_json', []);
            $order->setAttribute('attachments_json', []);
            $order->setAttribute('list_summary_only', true);
            if ($currentStatuses !== []) {
                $order->setAttribute('current_statuses', $currentStatuses);
                $order->setAttribute('statuses', array_values(array_filter(array_unique($currentStatuses))));
            }
        }
    }

    /**
     * @return array<int, string>
     */
    public static function linesFromText(?string $text): array
    {
        $text = trim((string) $text);
        if ($text === '') {
            return [];
        }

        return collect(preg_split('/\r\n|\r|\n/', $text) ?: [])
            ->map(fn ($line) => trim((string) $line))
            ->filter()
            ->values()
            ->all();
    }

    /**
     * @return array{id: int|null, name: mixed, email: mixed}
     */
    public static function auditRecord(mixed $id, mixed $name, mixed $email): array
    {
        return [
            'id' => is_numeric($id) ? (int) $id : null,
            'name' => $name,
            'email' => $email,
        ];
    }
}
