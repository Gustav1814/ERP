<?php

namespace App\Services\Crm;

use App\Models\Crm\Device;
use App\Models\Crm\ErpOrder;

class DeviceSyncService
{
    /**
     * Sync devices from crm_payload_json inventory_detail into the devices table.
     *
     * Replaces all existing device rows for the given order with the current
     * inventory_detail.devices[].summaries[] data.
     */
    public static function syncFromOrder(ErpOrder $order): void
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);
        $companyId = $order->company_id;

        // Collect all device rows from the JSON structure
        $rows = [];
        foreach ($devices as $device) {
            $device = (array) $device;
            $summaries = (array) ($device['summaries'] ?? $device['summary'] ?? []);

            // Handle single summary object (not array of summaries)
            if (isset($summaries['order_id']) || isset($summaries['serial_number'])) {
                $summaries = [$summaries];
            }

            foreach ($summaries as $summary) {
                $summary = (array) $summary;
                $rows[] = [
                    'erp_order_id'              => $order->id,
                    'company_id'                => $companyId,
                    'source_order_id'           => self::str($summary, 'order_id'),
                    'device_type'               => self::str($summary, 'device_type') ?: self::str($device, 'inventory_type'),
                    'serial_number'             => self::str($summary, 'serial_number'),
                    'model_type'                => self::str($summary, 'model_type'),
                    'part_number'               => self::str($summary, 'part_number'),
                    'location'                  => self::str($summary, 'location'),
                    'processor'                 => self::str($summary, 'processor'),
                    'gpu'                       => self::str($summary, 'gpu'),
                    'ram'                       => self::str($summary, 'ram'),
                    'storage'                   => self::str($summary, 'storage'),
                    'os'                        => self::str($summary, 'os'),
                    'battery_health'            => self::str($summary, 'battery_health'),
                    'display'                   => self::str($summary, 'display'),
                    'touch'                     => self::str($summary, 'touch'),
                    'cosmetic_condition_grade'  => self::str($summary, 'cosmetic_condition_grade'),
                    'notes'                     => self::str($summary, 'notes'),
                    'data_wipe_enabled'         => !empty($summary['data_wipe_enabled']),
                    'data_wipe_calendar'        => self::str($summary, 'data_wipe_calendar'),
                    'hdd_model'                 => self::str($summary, 'hdd_model'),
                    'hdd_serial_number'         => self::str($summary, 'hdd_serial_number'),
                    'secondary_hdd_model'       => self::str($summary, 'secondary_hdd_model'),
                    'secondary_hdd_serial_number' => self::str($summary, 'secondary_hdd_serial_number'),
                    'next_step'                 => self::str($summary, 'next_step'),
                ];
            }
        }

        // Also check simple_summary if present (short-form rows)
        $simpleSummary = (array) ($inventoryDetail['simple_summary'] ?? []);
        foreach ($simpleSummary as $row) {
            $row = (array) $row;
            $count = max(1, (int) ($row['count'] ?? 1));
            for ($i = 0; $i < $count; $i++) {
                $rows[] = [
                    'erp_order_id'              => $order->id,
                    'company_id'                => $companyId,
                    'source_order_id'           => self::str($row, 'order_number'),
                    'device_type'               => self::str($row, 'device_type'),
                    'serial_number'             => null,
                    'model_type'                => null,
                    'part_number'               => null,
                    'location'                  => null,
                    'processor'                 => null,
                    'gpu'                       => null,
                    'ram'                       => null,
                    'storage'                   => null,
                    'os'                        => null,
                    'battery_health'            => null,
                    'display'                   => null,
                    'touch'                     => null,
                    'cosmetic_condition_grade'  => null,
                    'notes'                     => null,
                    'data_wipe_enabled'         => false,
                    'data_wipe_calendar'        => null,
                    'hdd_model'                 => null,
                    'hdd_serial_number'         => null,
                    'secondary_hdd_model'       => null,
                    'secondary_hdd_serial_number' => null,
                    'next_step'                 => null,
                ];
            }
        }

        // Replace all devices for this order
        Device::where('erp_order_id', $order->id)->forceDelete();

        foreach ($rows as $row) {
            Device::create($row);
        }
    }

    /**
     * Backfill devices table from all existing orders.
     */
    public static function backfillAll(): int
    {
        $count = 0;
        ErpOrder::query()
            ->whereNotNull('crm_payload_json')
            ->chunkById(100, function ($orders) use (&$count) {
                foreach ($orders as $order) {
                    self::syncFromOrder($order);
                    $count++;
                }
            });

        return $count;
    }

    private static function str(array $data, string $key): ?string
    {
        $value = $data[$key] ?? null;
        if ($value === null || $value === '') {
            return null;
        }
        return (string) $value;
    }
}
