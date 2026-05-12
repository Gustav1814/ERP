<?php

namespace App\Services\Crm;

use App\Enums\ErpOrderStatus;

class ErpOrderStatusService
{
    public function ingestStatuses(): array
    {
        return [ErpOrderStatus::Scheduled->value];
    }

    public function syncFromSelections(array $existingStatuses, array $services, array $serializationServices): array
    {
        $existing = $this->normalize($existingStatuses);
        $activeTracks = $this->tracksForSelections($services, $serializationServices);
        $statuses = [ErpOrderStatus::Scheduled->value];

        foreach ($activeTracks as $track) {
            $statuses[] = $this->statusForTrack($existing, $track);
        }

        return $this->normalize($statuses);
    }

    public function normalize(array $statuses): array
    {
        $valid = ErpOrderStatus::values();
        $normalized = [];

        foreach ($statuses as $status) {
            $value = trim((string) $status);
            if ($value === '' || ! in_array($value, $valid, true) || in_array($value, $normalized, true)) {
                continue;
            }
            $normalized[] = $value;
        }

        return $normalized !== [] ? $normalized : [ErpOrderStatus::Scheduled->value];
    }

    public function primaryStatus(array $statuses): string
    {
        return $this->normalize($statuses)[0];
    }

    private function statusForTrack(array $existingStatuses, string $track): string
    {
        $prefix = $track.'_';
        foreach ($existingStatuses as $status) {
            if (str_starts_with((string) $status, $prefix)) {
                return (string) $status;
            }
        }

        return $track.'_pending';
    }

    private function tracksForSelections(array $services, array $serializationServices): array
    {
        $tracks = [];

        foreach ($services as $service) {
            $track = $this->trackForServiceLabel((string) $service);
            if ($track !== null) {
                $tracks[$track] = true;
            }
        }

        if ($serializationServices !== []) {
            $tracks['serialization'] = true;
        }

        return array_keys($tracks);
    }

    private function trackForServiceLabel(string $label): ?string
    {
        $normalized = strtolower(trim($label));
        if ($normalized === '') {
            return null;
        }

        if (str_contains($normalized, 'data wipe')) {
            return 'data_wipe';
        }

        if (str_contains($normalized, 'buyback')) {
            return 'buyback';
        }

        if (
            str_contains($normalized, 'physical')
            || str_contains($normalized, 'destruction')
            || str_contains($normalized, 'hardkill')
            || str_contains($normalized, 'recycle')
        ) {
            return 'physical_destruction';
        }

        return null;
    }
}
