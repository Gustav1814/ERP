<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SummarySerialNumberValidator
{
    /** @var list<string> */
    private const EXEMPT_SERIALS = ['n/a', 'missing'];

    /**
     * @param  array<int, array<string, mixed>>  $devices
     */
    public static function validateDevicesForOrder(array $devices, int $erpOrderId): ?string
    {
        $serials = self::normalizedSerialsFromDevices($devices);
        if ($serials === []) {
            return null;
        }

        $duplicateInPayload = self::firstDuplicateInPayload($serials);
        if ($duplicateInPayload !== null) {
            return 'Duplicate serial number(s), each line must be unique: '.$duplicateInPayload;
        }

        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return null;
        }

        $conflict = self::firstDatabaseConflict(array_keys($serials), $erpOrderId);
        if ($conflict !== null) {
            return 'Serial number already exists on another row: '.$conflict;
        }

        return null;
    }

    /**
     * @param  array<int, array<string, mixed>>  $devices
     * @return array<string, array{serial: string, order_id: string}> normalized serial => entry
     */
    public static function normalizedSerialsFromDevices(array $devices): array
    {
        $serials = [];
        foreach ($devices as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            $display = trim((string) ($summary['serial_number'] ?? ''));
            $normalized = self::normalizeSerial($display);
            if ($normalized === '') {
                continue;
            }
            $serials[$normalized] = [
                'serial' => $display,
                'order_id' => trim((string) ($summary['order_id'] ?? '')),
            ];
        }

        return $serials;
    }

    public static function normalizeSerial(string $serial): string
    {
        $normalized = strtolower(trim($serial));
        if ($normalized === '' || self::isExemptSerial($serial)) {
            return '';
        }

        return $normalized;
    }

    public static function isExemptSerial(string $serial): bool
    {
        return in_array(strtolower(trim($serial)), self::EXEMPT_SERIALS, true);
    }

    /**
     * @param  array<string, array{serial: string, order_id: string}>  $serials
     */
    private static function firstDuplicateInPayload(array $serials): ?string
    {
        $seen = [];
        foreach ($serials as $normalized => $entry) {
            if (isset($seen[$normalized])) {
                return self::formatSerialConflict($entry['serial'], $seen[$normalized]['order_id']);
            }
            $seen[$normalized] = $entry;
        }

        return null;
    }

    /**
     * @param  list<string>  $normalizedSerials
     */
    private static function firstDatabaseConflict(array $normalizedSerials, int $erpOrderId): ?string
    {
        $query = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', '!=', $erpOrderId)
            ->where(function ($builder) use ($normalizedSerials): void {
                foreach ($normalizedSerials as $serial) {
                    $builder->orWhereRaw('LOWER(TRIM(serial_number)) = ?', [$serial]);
                }
            });

        $row = $query->select(['serial_number', 'order_id'])->first();
        if ($row === null) {
            return null;
        }

        $serial = trim((string) ($row->serial_number ?? ''));
        if ($serial === '') {
            return null;
        }

        return self::formatSerialConflict($serial, (string) ($row->order_id ?? ''));
    }

    private static function formatSerialConflict(string $serial, string $orderId = ''): string
    {
        $serial = trim($serial);
        $orderId = trim($orderId);
        if ($orderId !== '') {
            return $serial.' (Order ID: '.$orderId.')';
        }

        return $serial;
    }
}
