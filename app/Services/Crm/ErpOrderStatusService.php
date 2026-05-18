<?php

namespace App\Services\Crm;

use App\Enums\ErpOrderStatus;

class ErpOrderStatusService
{
    public const TRACK_SCHEDULED = 'scheduled';

    public const TRACK_SERIALIZATION = 'serialization';

    public const TRACK_DATA_WIPE = 'data_wipe';

    public const TRACK_PHYSICAL_DESTRUCTION = 'physical_destruction';

    public const TRACK_BUYBACK = 'buyback';

    public const TRACKS = [
        self::TRACK_SCHEDULED,
        self::TRACK_SERIALIZATION,
        self::TRACK_DATA_WIPE,
        self::TRACK_PHYSICAL_DESTRUCTION,
        self::TRACK_BUYBACK,
    ];

    public function ingestCurrentStatuses(): array
    {
        return [
            self::TRACK_SCHEDULED => ErpOrderStatus::Scheduled->value,
        ];
    }

    public function ingestStatuses(): array
    {
        return $this->flattenCurrentStatuses($this->ingestCurrentStatuses());
    }

    public function syncFromSelections(array $existingStatuses, array $services, array $serializationServices): array
    {
        $current = $this->currentStatusesFromFlat($existingStatuses);

        return $this->flattenCurrentStatuses(
            $this->syncCurrentStatusesFromSelections($current, $services, $serializationServices),
        );
    }

    public function syncCurrentStatusesFromSelections(array $currentStatuses, array $services, array $serializationServices): array
    {
        $current = $this->normalizeCurrentStatuses($currentStatuses);
        $activeTracks = $this->tracksForSelections($services, $serializationServices);
        $next = [
            self::TRACK_SCHEDULED => $current[self::TRACK_SCHEDULED] ?? ErpOrderStatus::Scheduled->value,
        ];

        $serializationCompleted =
            ($current[self::TRACK_SERIALIZATION] ?? null) === ErpOrderStatus::SerializationCompleted->value;

        foreach ($activeTracks as $track) {
            if ($track === self::TRACK_BUYBACK) {
                $next[$track] = $serializationCompleted
                    ? ErpOrderStatus::BuybackCompleted->value
                    : ($current[$track] ?? ErpOrderStatus::BuybackPending->value);
                continue;
            }
            $next[$track] = $current[$track] ?? ($track.'_pending');
        }

        return $this->normalizeCurrentStatuses($next);
    }

    /**
     * When serialization is completed, route inhouse tracks by service:
     * data wipe / physical destruction → scheduled; buyback → completed only.
     */
    public function bootstrapInhouseTracksOnSerializationComplete(array $currentStatuses, array $services): array
    {
        $current = $this->normalizeCurrentStatuses($currentStatuses);

        if (($current[self::TRACK_SERIALIZATION] ?? null) !== ErpOrderStatus::SerializationCompleted->value) {
            return $current;
        }

        foreach ($services as $service) {
            $track = $this->trackForServiceLabel((string) $service);
            if ($track === null || $track === self::TRACK_SERIALIZATION || $track === self::TRACK_SCHEDULED) {
                continue;
            }

            if ($track === self::TRACK_BUYBACK) {
                $current[$track] = ErpOrderStatus::BuybackCompleted->value;
                continue;
            }

            $scheduled = $track.'_scheduled';
            if (! $this->isValidStatusForTrack($track, $scheduled)) {
                continue;
            }

            $existing = $current[$track] ?? null;
            $pending = $track.'_pending';
            if ($existing === null || $existing === $pending) {
                $current[$track] = $scheduled;
            }
        }

        return $this->normalizeCurrentStatuses($current);
    }

    public function mergeCurrentStatuses(array $currentStatuses, array $updates): array
    {
        $current = $this->normalizeCurrentStatuses($currentStatuses);

        foreach ($updates as $track => $status) {
            $trackKey = trim((string) $track);
            $statusValue = trim((string) $status);
            if (! in_array($trackKey, self::TRACKS, true) || ! $this->isValidStatusForTrack($trackKey, $statusValue)) {
                continue;
            }
            $current[$trackKey] = $statusValue;
        }

        return $this->normalizeCurrentStatuses($current);
    }

    public function currentStatusesFromFlat(array $flatStatuses): array
    {
        $flat = $this->normalize($flatStatuses);
        $current = [
            self::TRACK_SCHEDULED => ErpOrderStatus::Scheduled->value,
        ];

        foreach ($flat as $status) {
            if ($status === ErpOrderStatus::Scheduled->value) {
                $current[self::TRACK_SCHEDULED] = $status;
                continue;
            }

            $track = $this->trackForStatusValue($status);
            if ($track !== null) {
                $current[$track] = $status;
            }
        }

        return $this->normalizeCurrentStatuses($current);
    }

    public function normalizeCurrentStatuses(array $currentStatuses): array
    {
        $normalized = [];

        foreach ($currentStatuses as $track => $status) {
            $trackKey = trim((string) $track);
            $statusValue = trim((string) $status);
            if (! in_array($trackKey, self::TRACKS, true) || ! $this->isValidStatusForTrack($trackKey, $statusValue)) {
                continue;
            }
            $normalized[$trackKey] = $statusValue;
        }

        if ($this->serializationWorkflowActive($normalized[self::TRACK_SERIALIZATION] ?? null)) {
            unset($normalized[self::TRACK_SCHEDULED]);
        } elseif (! isset($normalized[self::TRACK_SCHEDULED])) {
            $normalized[self::TRACK_SCHEDULED] = ErpOrderStatus::Scheduled->value;
        }

        return $normalized;
    }

    public function flattenCurrentStatuses(array $currentStatuses): array
    {
        $current = $this->normalizeCurrentStatuses($currentStatuses);
        $flat = [];

        foreach (self::TRACKS as $track) {
            if (! array_key_exists($track, $current)) {
                continue;
            }
            if ($track === self::TRACK_SCHEDULED && $this->serializationWorkflowActive($current[self::TRACK_SERIALIZATION] ?? null)) {
                continue;
            }
            $flat[] = $current[$track];
        }

        return $this->normalize($flat);
    }

    /**
     * Serialization track has started (picked up → pending, or later).
     */
    private function serializationWorkflowActive(?string $serializationStatus): bool
    {
        if ($serializationStatus === null || $serializationStatus === '') {
            return false;
        }

        return in_array($serializationStatus, [
            ErpOrderStatus::SerializationPending->value,
            ErpOrderStatus::SerializationInProgress->value,
            ErpOrderStatus::SerializationCompleted->value,
        ], true);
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

    public function isValidStatusForTrack(string $track, string $status): bool
    {
        return in_array($status, $this->validStatusesForTrack($track), true);
    }

    public function validStatusesForTrack(string $track): array
    {
        if ($track === self::TRACK_SCHEDULED) {
            return [ErpOrderStatus::Scheduled->value];
        }

        $prefix = $track.'_';

        return array_values(array_filter(
            ErpOrderStatus::values(),
            static fn (string $status) => str_starts_with($status, $prefix),
        ));
    }

    private function trackForStatusValue(string $status): ?string
    {
        foreach (self::TRACKS as $track) {
            if ($track === self::TRACK_SCHEDULED) {
                continue;
            }
            if (str_starts_with($status, $track.'_')) {
                return $track;
            }
        }

        return null;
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
            $tracks[self::TRACK_SERIALIZATION] = true;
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
            return self::TRACK_DATA_WIPE;
        }

        if (str_contains($normalized, 'buyback')) {
            return self::TRACK_BUYBACK;
        }

        if (
            str_contains($normalized, 'physical')
            || str_contains($normalized, 'destruction')
            || str_contains($normalized, 'hardkill')
            || str_contains($normalized, 'recycle')
        ) {
            return self::TRACK_PHYSICAL_DESTRUCTION;
        }

        return null;
    }
}
