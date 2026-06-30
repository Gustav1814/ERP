<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;

/**
 * Records erp_order-scoped activity log entries for inventory / pickup sections.
 */
class OrderSectionActivityLogger
{
    /**
     * @return array<string, mixed>
     */
    public static function pickupDetailsSnapshot(ErpOrder $order, array $inventoryDetail): array
    {
        $pickupDate = $order->pickup_date;
        $pickupDateStr = $pickupDate !== null ? (string) $pickupDate : null;
        if ($pickupDateStr !== null && str_contains($pickupDateStr, ' ')) {
            $pickupDateStr = substr($pickupDateStr, 0, 10);
        }

        return [
            'pickup_date' => $pickupDateStr,
            'pickup_address_id' => $order->pickup_address_id,
            'pickup_inbound_source' => $order->pickup_inbound_source,
            'pickup_inbound_count' => $order->pickup_inbound_count,
            'pickup_total_weight_lbs' => $order->pickup_total_weight_lbs,
            'pickup_by' => trim((string) ($inventoryDetail['pickup_by'] ?? '')),
            'tracking_number' => trim((string) ($inventoryDetail['tracking_number'] ?? '')),
            'account_manager' => trim((string) ($inventoryDetail['account_manager'] ?? '')),
            'delivered_date' => (string) ($inventoryDetail['delivered_date'] ?? ''),
            'bol' => trim((string) ($inventoryDetail['bol'] ?? '')),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function contactSnapshot(array $fields): array
    {
        return [
            'primary_contact_name' => trim((string) ($fields['primary_contact_name'] ?? '')),
            'primary_email' => trim((string) ($fields['primary_email'] ?? '')),
            'primary_phone' => trim((string) ($fields['primary_phone'] ?? '')),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function roughSummaryContentSnapshot(array $inventoryDetail): array
    {
        $rough = (array) ($inventoryDetail['rough_summary'] ?? []);

        return [
            'weight_mode' => (string) ($rough['weight_mode'] ?? ''),
            'lines' => array_values((array) ($rough['lines'] ?? [])),
        ];
    }

    /**
     * @param  array<int, mixed>  $rows
     * @return array<int, array<string, string>>
     */
    public static function auditSimpleSummaryRows(array $rows): array
    {
        $out = [];
        foreach (array_values($rows) as $row) {
            if (! is_array($row)) {
                continue;
            }
            $line = [
                'order_number' => trim((string) ($row['order_number'] ?? '')),
                'device_type' => trim((string) ($row['device_type'] ?? '')),
                'count' => trim((string) ($row['count'] ?? '')),
                'weight_lbs' => trim((string) ($row['weight_lbs'] ?? '')),
            ];
            if ($line['order_number'] === '' && $line['device_type'] === '' && $line['count'] === '' && $line['weight_lbs'] === '') {
                continue;
            }
            $out[] = $line;
        }

        return $out;
    }

    /**
     * @param  array<int, mixed>  $devices
     * @return array<int, array<string, string>>
     */
    public static function auditDeviceSummaryRows(array $devices): array
    {
        $out = [];
        $summaryFields = [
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
            'data_wipe_enabled',
            'data_wipe_calendar',
            'erasure_method_1',
            'erasure_result_1',
            'hdd_model',
            'hdd_serial_number',
            'secondary_hdd_model',
            'secondary_hdd_serial_number',
            'next_step',
            'notes',
        ];
        foreach (array_values($devices) as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            $line = [];
            foreach ($summaryFields as $field) {
                if ($field === 'data_wipe_enabled') {
                    $line[$field] = (bool) ($summary[$field] ?? false);
                } else {
                    $line[$field] = trim((string) ($summary[$field] ?? ''));
                }
            }
            if ($line['device_type'] === '') {
                $line['device_type'] = trim((string) ($device['inventory_type'] ?? ''));
            }
            if ($line['order_id'] === '' && $line['device_type'] === '' && $line['serial_number'] === '') {
                continue;
            }
            $out[] = $line;
        }

        return $out;
    }

    /**
     * @return array<string, mixed>
     */
    public static function summaryTableSnapshot(array $inventoryDetail): array
    {
        $layout = trim((string) ($inventoryDetail['summary_layout'] ?? ''));
        $devices = array_values((array) ($inventoryDetail['devices'] ?? []));
        $simple = array_values((array) ($inventoryDetail['simple_summary'] ?? []));
        $simpleRows = self::auditSimpleSummaryRows($simple);
        $deviceRows = self::auditDeviceSummaryRows($devices);

        return [
            'summary_layout' => $layout,
            'simple_rows' => $simpleRows,
            'device_rows' => $deviceRows,
        ];
    }

    /**
     * @return array<int, string>
     */
    public static function fileNamesFromRows(array $rows): array
    {
        $names = [];
        foreach ($rows as $row) {
            if (! is_array($row)) {
                continue;
            }
            $name = trim((string) ($row['name'] ?? ''));
            if ($name !== '') {
                $names[] = $name;
            }
        }

        return $names;
    }

    /**
     * @return array<string, mixed>
     */
    public static function certificatesSnapshot(array $inventoryDetail): array
    {
        $rows = array_values((array) ($inventoryDetail['certificates'] ?? []));

        return [
            'file_names' => self::fileNamesFromRows($rows),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function pickupPhotosSnapshot(ErpOrder $order): array
    {
        $rows = array_values((array) ($order->pickup_photos_json ?? []));

        return [
            'file_names' => self::fileNamesFromRows($rows),
        ];
    }

    /**
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @param  array<string, mixed>  $extra
     */
    public static function logIfChanged(
        string $action,
        ErpOrder $order,
        array $before,
        array $after,
        ?Request $request = null,
        ?int $actorUserId = null,
        array $extra = [],
    ): void {
        if (json_encode($before) === json_encode($after)) {
            return;
        }

        ActivityLogger::record(
            $action,
            'erp_order',
            (int) $order->id,
            array_merge([
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'erp_order_id' => (int) $order->id,
                'before' => $before,
                'after' => $after,
            ], $extra),
            $request,
            $actorUserId,
        );
    }

    /**
     * @param  array<string, mixed>  $existingInventoryDetail
     * @param  array<string, mixed>  $normalizedInventoryDetail
     * @param  array<string, mixed>  $incomingInventoryDetail
     * @param  array<string, mixed>  $data
     */
    public static function recordInventoryPatchSections(
        ErpOrder $order,
        array $existingInventoryDetail,
        array $normalizedInventoryDetail,
        array $incomingInventoryDetail,
        array $data,
        array $orderPickupBefore,
        array $orderPickupAfter,
        Request $request,
        ?int $actorUserId,
    ): void {
        $pickupTouched = array_key_exists('pickup_date', $data)
            || array_key_exists('pickup_address_id', $data)
            || array_key_exists('pickup_inbound_source', $data)
            || array_key_exists('pickup_inbound_count', $data)
            || array_key_exists('pickup_total_weight_lbs', $data)
            || array_key_exists('pickup_by', $incomingInventoryDetail)
            || array_key_exists('tracking_number', $incomingInventoryDetail)
            || array_key_exists('account_manager', $incomingInventoryDetail)
            || array_key_exists('delivered_date', $incomingInventoryDetail)
            || array_key_exists('bol', $incomingInventoryDetail);

        if ($pickupTouched) {
            self::logIfChanged(
                'erp_order.pickup_details_updated',
                $order,
                $orderPickupBefore,
                $orderPickupAfter,
                $request,
                $actorUserId,
            );
        }

        if (array_key_exists('rough_summary', $incomingInventoryDetail)) {
            self::logIfChanged(
                'erp_order.rough_summary_updated',
                $order,
                self::roughSummaryContentSnapshot($existingInventoryDetail),
                self::roughSummaryContentSnapshot($normalizedInventoryDetail),
                $request,
                $actorUserId,
            );
        }

        $summaryTouched = array_key_exists('devices', $incomingInventoryDetail)
            || array_key_exists('simple_summary', $incomingInventoryDetail)
            || array_key_exists('summary_layout', $incomingInventoryDetail)
            || array_key_exists('summary', $incomingInventoryDetail);

        if ($summaryTouched) {
            self::logIfChanged(
                'erp_order.summary_table_updated',
                $order,
                self::summaryTableSnapshot($existingInventoryDetail),
                self::summaryTableSnapshot($normalizedInventoryDetail),
                $request,
                $actorUserId,
            );
        }

        if (array_key_exists('certificates', $incomingInventoryDetail)) {
            self::logIfChanged(
                'erp_order.certificates_updated',
                $order,
                self::certificatesSnapshot($existingInventoryDetail),
                self::certificatesSnapshot($normalizedInventoryDetail),
                $request,
                $actorUserId,
                ['operation' => 'save'],
            );
        }
    }

    /**
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @param  array<int, string>  $addedNames
     */
    public static function logCertificatesUpload(
        ErpOrder $order,
        array $before,
        array $after,
        array $addedNames,
        Request $request,
        ?int $actorUserId,
    ): void {
        self::logIfChanged(
            'erp_order.certificates_updated',
            $order,
            $before,
            $after,
            $request,
            $actorUserId,
            [
                'operation' => 'upload',
                'added_file_names' => $addedNames,
            ],
        );
    }

    /**
     * @param  array<string, mixed>  $before
     * @param  array<string, mixed>  $after
     * @param  array<int, string>  $addedNames
     */
    public static function logPickupPhotosChange(
        ErpOrder $order,
        array $before,
        array $after,
        string $operation,
        Request $request,
        ?int $actorUserId,
        array $extra = [],
    ): void {
        self::logIfChanged(
            'erp_order.pickup_photos_updated',
            $order,
            $before,
            $after,
            $request,
            $actorUserId,
            array_merge(['operation' => $operation], $extra),
        );
    }

    public static function logContactFromOrderContext(
        ErpOrder $order,
        array $before,
        array $after,
        Request $request,
        ?int $actorUserId,
    ): void {
        self::logIfChanged(
            'erp_order.contact_updated',
            $order,
            $before,
            $after,
            $request,
            $actorUserId,
            ['company_id' => (int) $order->company_id],
        );
    }
}
