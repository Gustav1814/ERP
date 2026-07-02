<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use App\Models\Crm\PickupByOption;

class PickupBySyncService
{
    /** @var list<string> */
    private const LEGACY_CARRIER_TOKENS = ['ups', 'usps', 'fedex', 'dhl'];

    /**
     * @param  list<string>  $optionNames
     */
    public function optionNames(): array
    {
        return PickupByOption::query()
            ->orderBy('sort_order')
            ->orderBy('name')
            ->pluck('name')
            ->map(fn ($name) => trim((string) $name))
            ->filter()
            ->values()
            ->all();
    }

    /**
     * @param  list<string>  $optionNames
     */
    public function resolveCarrierOptionName(array $optionNames): ?string
    {
        foreach ($optionNames as $name) {
            $lower = strtolower($name);
            if (str_contains($lower, 'ups') && str_contains($lower, 'fedex')) {
                return $name;
            }
        }

        return null;
    }

    /**
     * @param  list<string>  $optionNames
     */
    public function normalizePickupBy(string $value, array $optionNames): string
    {
        $trimmed = trim($value);
        if ($trimmed === '') {
            return '';
        }

        if (in_array($trimmed, $optionNames, true)) {
            return $trimmed;
        }

        $carrier = $this->resolveCarrierOptionName($optionNames);
        if ($carrier === null) {
            return $trimmed;
        }

        $lower = strtolower($trimmed);
        if (in_array($lower, self::LEGACY_CARRIER_TOKENS, true) || str_contains($lower, 'ups/usps')) {
            return $carrier;
        }

        return $trimmed;
    }

    /**
     * @param  list<string>  $optionNames
     */
    public function isCarrierPickupBy(string $value, array $optionNames = []): bool
    {
        $names = $optionNames !== [] ? $optionNames : $this->optionNames();
        $normalized = $this->normalizePickupBy($value, $names);
        $carrier = $this->resolveCarrierOptionName($names);

        return $carrier !== null && $normalized === $carrier;
    }

    public function isHbTeamPickupBy(string $value): bool
    {
        return strtolower(trim($value)) === 'hb team';
    }

    /**
     * @param  array<string, mixed>  $incoming
     * @param  array<string, mixed>  $existing
     */
    public function validateInventoryDetailPickupFields(array $incoming, array $existing): ?string
    {
        if (
            ! array_key_exists('pickup_by', $incoming)
            && ! array_key_exists('tracking_number', $incoming)
        ) {
            return null;
        }

        $optionNames = $this->optionNames();
        $pickupBy = array_key_exists('pickup_by', $incoming)
            ? trim((string) ($incoming['pickup_by'] ?? ''))
            : trim((string) ($existing['pickup_by'] ?? ''));
        $pickupBy = $this->normalizePickupBy($pickupBy, $optionNames);

        $tracking = array_key_exists('tracking_number', $incoming)
            ? trim((string) ($incoming['tracking_number'] ?? ''))
            : trim((string) ($existing['tracking_number'] ?? ''));

        if ($this->isCarrierPickupBy($pickupBy, $optionNames) && $tracking === '') {
            return 'Tracking number is required when Pickup By is UPS/USPS/FedEx/DHL.';
        }

        return null;
    }

    public function propagateRename(string $from, string $to): int
    {
        $from = trim($from);
        $to = trim($to);
        if ($from === '' || $to === '' || $from === $to) {
            return 0;
        }

        $updated = 0;
        ErpOrder::query()
            ->orderBy('id')
            ->chunkById(100, function ($orders) use ($from, $to, &$updated) {
                foreach ($orders as $order) {
                    $payload = (array) ($order->crm_payload_json ?? []);
                    $detail = (array) ($payload['inventory_detail'] ?? []);
                    if (trim((string) ($detail['pickup_by'] ?? '')) !== $from) {
                        continue;
                    }
                    $detail['pickup_by'] = $to;
                    $payload['inventory_detail'] = $detail;
                    $order->forceFill(['crm_payload_json' => $payload])->save();
                    $updated++;
                }
            });

        return $updated;
    }

    /** Map legacy UPS/USPS/FedEx/DHL values on orders to the combined settings option. */
    public function migrateLegacyPickupByValues(): int
    {
        $optionNames = $this->optionNames();
        $carrier = $this->resolveCarrierOptionName($optionNames);
        if ($carrier === null) {
            return 0;
        }

        $updated = 0;
        ErpOrder::query()
            ->orderBy('id')
            ->chunkById(100, function ($orders) use ($optionNames, $carrier, &$updated) {
                foreach ($orders as $order) {
                    $payload = (array) ($order->crm_payload_json ?? []);
                    $detail = (array) ($payload['inventory_detail'] ?? []);
                    $current = trim((string) ($detail['pickup_by'] ?? ''));
                    if ($current === '') {
                        continue;
                    }
                    $normalized = $this->normalizePickupBy($current, $optionNames);
                    if ($normalized === $current) {
                        continue;
                    }
                    $detail['pickup_by'] = $normalized;
                    $payload['inventory_detail'] = $detail;
                    $order->forceFill(['crm_payload_json' => $payload])->save();
                    $updated++;
                }
            });

        return $updated;
    }
}
