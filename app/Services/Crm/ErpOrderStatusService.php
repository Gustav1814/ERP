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

    public const TRACK_ITAD_SERIALIZATION = 'itad_serialization';

    public const TRACKS = [
        self::TRACK_SCHEDULED,
        self::TRACK_SERIALIZATION,
        self::TRACK_ITAD_SERIALIZATION,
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

        // Preserve serialization track if it was previously active (we only drop inhouse
        // tracks based on selection; serialization is driven by serialization_services).
        if (isset($current[self::TRACK_SERIALIZATION])) {
            $next[self::TRACK_SERIALIZATION] = $current[self::TRACK_SERIALIZATION];
        }

        foreach ($activeTracks as $track) {
            $next[$track] = $current[$track] ?? ($track.'_pending');
        }

        return $this->normalizeCurrentStatuses($next);
    }

    /**
     * Centralized reconciliation that should run after any status mutation. It:
     *  - Bootstraps inhouse tracks (data_wipe / physical_destruction / buyback) to `_scheduled`
     *    once serialization is completed for each service the customer selected.
     *  - Tears down inhouse tracks for services that are no longer selected so stale rows
     *    don't keep showing up in the wrong queue.
     *  - Tears down inhouse tracks if serialization was rolled back from completed, so the
     *    order returns to the serialization workflow cleanly.
     */
    public function reconcileCurrentStatuses(
        array $currentStatuses,
        array $services,
        array $serializationServices
    ): array {
        $current = $this->normalizeCurrentStatuses($currentStatuses);
        $serialization = $current[self::TRACK_SERIALIZATION] ?? null;
        $serializationCompleted = $serialization === ErpOrderStatus::SerializationCompleted->value;
        $selectedInhouseTracks = array_values(array_filter(
            $this->tracksForSelections($services, $serializationServices),
            fn (string $track) => $track !== self::TRACK_SERIALIZATION && $track !== self::TRACK_SCHEDULED,
        ));
        $selectedLookup = array_flip($selectedInhouseTracks);

        foreach ([self::TRACK_DATA_WIPE, self::TRACK_PHYSICAL_DESTRUCTION, self::TRACK_BUYBACK] as $track) {
            $existing = $current[$track] ?? null;

            if (! $serializationCompleted) {
                if ($existing !== null) {
                    unset($current[$track]);
                }

                continue;
            }

            if (! isset($selectedLookup[$track])) {
                if ($existing !== null) {
                    unset($current[$track]);
                }

                continue;
            }

            if ($existing === null || $existing === $track.'_pending') {
                $current[$track] = $track.'_scheduled';
            }
        }

        $requiresItadSerialization = $this->requiresItadSerializationWorkflow($serializationServices);
        $itadSerialization = $current[self::TRACK_ITAD_SERIALIZATION] ?? null;
        if (! $serializationCompleted || ! $requiresItadSerialization) {
            if ($itadSerialization !== null) {
                unset($current[self::TRACK_ITAD_SERIALIZATION]);
            }
        } elseif ($itadSerialization === null || $itadSerialization === self::TRACK_ITAD_SERIALIZATION.'_pending') {
            $current[self::TRACK_ITAD_SERIALIZATION] = self::TRACK_ITAD_SERIALIZATION.'_scheduled';
        }

        return $this->normalizeCurrentStatuses($current);
    }

    /**
     * Remove inhouse track statuses that are not backed by a selected CRM service label.
     * Use when presenting orders so stale physical_destruction rows (e.g. from legacy Recycle mapping) are hidden.
     */
    public function filterInhouseTracksBySelectedServices(
        array $currentStatuses,
        array $services,
        array $serializationServices = [],
    ): array {
        $current = $this->normalizeCurrentStatuses($currentStatuses);
        $selectedInhouseTracks = array_values(array_filter(
            $this->tracksForSelections($services, $serializationServices),
            fn (string $track) => $track !== self::TRACK_SERIALIZATION && $track !== self::TRACK_SCHEDULED,
        ));
        $selectedLookup = array_flip($selectedInhouseTracks);

        foreach ([self::TRACK_DATA_WIPE, self::TRACK_PHYSICAL_DESTRUCTION, self::TRACK_BUYBACK] as $track) {
            if (! isset($selectedLookup[$track])) {
                unset($current[$track]);
            }
        }

        if (! $this->requiresItadSerializationWorkflow($serializationServices)) {
            unset($current[self::TRACK_ITAD_SERIALIZATION]);
        }

        return $this->normalizeCurrentStatuses($current);
    }

    /**
     * Returns the status that best represents the order's current workflow stage for UI
     * pills, dashboards, and the `erp_orders.status` column. Prefers (in order):
     *  - The most advanced inhouse track that is in_progress or completed.
     *  - Any inhouse track that has been started (scheduled / pending).
     *  - Serialization track if active.
     *  - Scheduled (default).
     */
    public function displayStatus(array $currentStatuses): string
    {
        $current = $this->normalizeCurrentStatuses($currentStatuses);
        $inhouseTracks = [
            self::TRACK_ITAD_SERIALIZATION,
            self::TRACK_DATA_WIPE,
            self::TRACK_PHYSICAL_DESTRUCTION,
            self::TRACK_BUYBACK,
        ];

        $stagePriority = static function (string $status): int {
            if (str_ends_with($status, '_in_progress')) {
                return 3;
            }
            if (str_ends_with($status, '_completed')) {
                return 2;
            }
            if (str_ends_with($status, '_scheduled')) {
                return 1;
            }
            return 0;
        };

        $best = null;
        $bestScore = -1;
        foreach ($inhouseTracks as $track) {
            $status = $current[$track] ?? null;
            if ($status === null) {
                continue;
            }
            $score = $stagePriority($status);
            if ($score > $bestScore) {
                $best = $status;
                $bestScore = $score;
            }
        }

        if ($best !== null) {
            return $best;
        }

        if (isset($current[self::TRACK_SERIALIZATION])) {
            return $current[self::TRACK_SERIALIZATION];
        }

        return $current[self::TRACK_SCHEDULED] ?? ErpOrderStatus::Scheduled->value;
    }

    /**
     * When serialization is completed, route inhouse tracks by service:
     * data wipe / physical destruction / buyback → scheduled when serialization completes.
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
            if (! in_array($trackKey, self::TRACKS, true)) {
                continue;
            }
            if ($status === null || (is_string($status) && trim($status) === '')) {
                unset($current[$trackKey]);

                continue;
            }
            $statusValue = trim((string) $status);
            if (! $this->isValidStatusForTrack($trackKey, $statusValue)) {
                continue;
            }
            $existing = $current[$trackKey] ?? null;
            if ($this->isInhouseWorkflowTrack($trackKey) && ! $this->canAdvanceInhouseStatus($existing, $statusValue)) {
                continue;
            }
            $current[$trackKey] = $statusValue;
        }

        return $this->normalizeCurrentStatuses($current);
    }

    private function isInhouseWorkflowTrack(string $track): bool
    {
        return in_array($track, [
            self::TRACK_ITAD_SERIALIZATION,
            self::TRACK_DATA_WIPE,
            self::TRACK_PHYSICAL_DESTRUCTION,
            self::TRACK_BUYBACK,
        ], true);
    }

    private function inhouseStatusRank(?string $status): int
    {
        if ($status === null || $status === '') {
            return 0;
        }
        if (str_ends_with($status, '_completed')) {
            return 3;
        }
        if (str_ends_with($status, '_in_progress')) {
            return 2;
        }
        if (str_ends_with($status, '_scheduled') || str_ends_with($status, '_pending')) {
            return 1;
        }

        return 0;
    }

    private function canAdvanceInhouseStatus(?string $from, string $to): bool
    {
        if ($from !== null && str_ends_with($from, '_completed')) {
            return false;
        }

        return $this->inhouseStatusRank($to) >= $this->inhouseStatusRank($from);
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

        if ($this->requiresItadSerializationWorkflow($serializationServices)) {
            $tracks[self::TRACK_ITAD_SERIALIZATION] = true;
        }

        return array_keys($tracks);
    }

    /** Per-unit summary table workflow (excludes Summary Only inbound processing). */
    public function requiresItadSerializationWorkflow(array $serializationServices): bool
    {
        if ($serializationServices === []) {
            return false;
        }

        foreach ($serializationServices as $service) {
            if (strcasecmp(trim((string) $service), 'Summary Only') === 0) {
                return false;
            }
        }

        return true;
    }

    public function trackForServiceLabel(string $label): ?string
    {
        $normalized = strtolower(trim($label));
        if ($normalized === '') {
            return null;
        }

        if (
            str_contains($normalized, 'data wipe')
            || str_contains($normalized, 'datawipe')
            || str_contains($normalized, 'data_wipe')
            || str_contains($normalized, 'wipe')
        ) {
            return self::TRACK_DATA_WIPE;
        }

        if (
            str_contains($normalized, 'buyback')
            || str_contains($normalized, 'buy back')
            || str_contains($normalized, 'buy-back')
        ) {
            return self::TRACK_BUYBACK;
        }

        if (
            str_contains($normalized, 'physical')
            || str_contains($normalized, 'destruction')
            || str_contains($normalized, 'destroy')
            || str_contains($normalized, 'hardkill')
            || str_contains($normalized, 'hard kill')
            || str_contains($normalized, 'shred')
        ) {
            return self::TRACK_PHYSICAL_DESTRUCTION;
        }

        return null;
    }
}
