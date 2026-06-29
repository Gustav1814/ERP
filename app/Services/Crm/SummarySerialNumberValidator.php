<?php

namespace App\Services\Crm;

class SummarySerialNumberValidator
{
    /**
     * @param  array<int, array<string, mixed>>  $devices
     */
    public static function validateDevicesForOrder(array $devices, int $erpOrderId): ?string
    {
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
        return in_array(strtolower(trim($serial)), ['n/a', 'missing'], true);
    }
}
