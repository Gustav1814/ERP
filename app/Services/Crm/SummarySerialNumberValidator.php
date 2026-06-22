<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SummarySerialNumberValidator
{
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
     * @return array<string, string> normalized serial => display serial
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
            $serials[$normalized] = $display;
        }

        return $serials;
    }

    public static function normalizeSerial(string $serial): string
    {
        return strtolower(trim($serial));
    }

    /**
     * @param  array<string, string>  $serials
     */
    private static function firstDuplicateInPayload(array $serials): ?string
    {
        $seen = [];
        foreach ($serials as $normalized => $display) {
            if (isset($seen[$normalized])) {
                return $display;
            }
            $seen[$normalized] = true;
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

        $existing = trim((string) $query->value('serial_number'));

        return $existing !== '' ? $existing : null;
    }
}
