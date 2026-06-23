<?php

namespace App\Services\Crm;

use App\Services\Notifications\BusinessDayCalculator;
use Carbon\CarbonInterface;

/**
 * Pure ITAD dashboard classification helpers (queue stages, SLA, marketplace readiness).
 */
class ItadDashboardClassifier
{
    public const SLA_BUSINESS_DAYS = 5;

  /** @var list<string> */
    public const ITAD_SERVICES = [
        ErpOrderStatusService::TRACK_ITAD_SERIALIZATION,
        ErpOrderStatusService::TRACK_DATA_WIPE,
        ErpOrderStatusService::TRACK_PHYSICAL_DESTRUCTION,
        ErpOrderStatusService::TRACK_BUYBACK,
    ];

    public function __construct(
        private readonly ErpOrderStatusService $statusService,
        private readonly BusinessDayCalculator $businessDays,
    ) {}

    /**
     * @param  list<string>  $userPermissions
     * @return list<string>
     */
    public function visibleServices(array $userPermissions): array
    {
        $map = [
            ErpOrderStatusService::TRACK_ITAD_SERIALIZATION => 'itad.serialization.view',
            ErpOrderStatusService::TRACK_DATA_WIPE => 'itad.data_wipe.view',
            ErpOrderStatusService::TRACK_PHYSICAL_DESTRUCTION => 'itad.physical_destruction.view',
            ErpOrderStatusService::TRACK_BUYBACK => 'itad.buyback.view',
        ];

        return array_values(array_filter(
            self::ITAD_SERVICES,
            fn (string $service) => in_array($map[$service] ?? '', $userPermissions, true),
        ));
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    public function sortingComplete(array $currentStatuses): bool
    {
        return ($currentStatuses[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null) === 'serialization_completed';
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    public function orderMatchesServiceStage(
        string $service,
        string $stage,
        array $currentStatuses,
        array $services,
        array $serializationServices,
        bool $summaryTableLocked,
        bool $summaryTableHasContent,
    ): bool {
        if (! $this->sortingComplete($currentStatuses)) {
            return false;
        }

        if ($service === ErpOrderStatusService::TRACK_ITAD_SERIALIZATION) {
            if (! $this->statusService->requiresItadSerializationWorkflow($serializationServices)) {
                return false;
            }

            return $this->itadSerializationStage(
                $currentStatuses,
                $summaryTableLocked,
                $summaryTableHasContent,
            ) === $stage;
        }

        if (! $this->orderHasSelectedService($service, $services, $serializationServices)) {
            return false;
        }

        $status = $currentStatuses[$service] ?? null;
        if (! is_string($status) || $status === '') {
            return false;
        }

        return $this->statusMatchesStage($service, $stage, $status);
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    public function itadSerializationStage(
        array $currentStatuses,
        bool $summaryTableLocked,
        bool $summaryTableHasContent,
    ): ?string {
        $explicit = $currentStatuses[ErpOrderStatusService::TRACK_ITAD_SERIALIZATION] ?? null;
        if (is_string($explicit) && $explicit !== '') {
            return $this->stageFromStatus($explicit);
        }

        if ($summaryTableLocked) {
            return 'completed';
        }

        if ($summaryTableHasContent) {
            return 'in_progress';
        }

        return 'pending';
    }

    public function statusMatchesStage(string $service, string $stage, string $status): bool
    {
        $resolved = $this->stageFromStatus($status);
        if ($resolved === null) {
            return false;
        }

        if ($stage === 'pending' && $resolved === 'pending') {
            return true;
        }

        return $resolved === $stage;
    }

    public function stageFromStatus(string $status): ?string
    {
        if (str_ends_with($status, '_completed')) {
            return 'completed';
        }
        if (str_ends_with($status, '_in_progress')) {
            return 'in_progress';
        }
        if (str_ends_with($status, '_scheduled') || str_ends_with($status, '_pending')) {
            return 'pending';
        }

        return null;
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    public function orderMarketplaceReady(
        array $currentStatuses,
        array $services,
        array $serializationServices,
        bool $summaryTableLocked,
    ): bool {
        if (! $this->sortingComplete($currentStatuses)) {
            return false;
        }

        if (! $this->inhouseCrmTracksCompleted($currentStatuses, $services, $serializationServices)) {
            return false;
        }

        if (! $this->statusService->requiresItadSerializationWorkflow($serializationServices)) {
            return true;
        }

        return $this->itadSerializationWorkflowComplete($currentStatuses, $serializationServices, $summaryTableLocked);
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    public function itadSerializationWorkflowComplete(
        array $currentStatuses,
        array $serializationServices,
        bool $summaryTableLocked,
    ): bool {
        if (! $this->statusService->requiresItadSerializationWorkflow($serializationServices)) {
            return false;
        }

        if (! $this->sortingComplete($currentStatuses)) {
            return false;
        }

        $explicit = $currentStatuses[ErpOrderStatusService::TRACK_ITAD_SERIALIZATION] ?? null;
        if (is_string($explicit) && str_ends_with($explicit, '_completed')) {
            return true;
        }

        return $summaryTableLocked;
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $visibleServices
     */
    public function orderIsActiveItadWork(
        array $currentStatuses,
        array $services,
        array $serializationServices,
        array $visibleServices,
        bool $summaryTableLocked,
        bool $summaryTableHasContent,
    ): bool {
        if (! $this->sortingComplete($currentStatuses)) {
            return false;
        }

        foreach ($visibleServices as $service) {
            foreach (['pending', 'in_progress'] as $stage) {
                if ($this->orderMatchesServiceStage(
                    $service,
                    $stage,
                    $currentStatuses,
                    $services,
                    $serializationServices,
                    $summaryTableLocked,
                    $summaryTableHasContent,
                )) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * @param  array<string, array{updated_at: ?string}>  $trackActivity
     * @param  list<string>  $visibleServices
     */
    public function isSlaAttentionTrack(
        string $track,
        ?string $status,
        array $trackActivity,
        array $visibleServices,
        ?CarbonInterface $now = null,
    ): bool {
        if (! in_array($track, $visibleServices, true)) {
            return false;
        }

        if (! is_string($status) || $status === '') {
            return false;
        }

        $stage = $this->stageFromStatus($status);
        if ($stage !== 'pending' && $stage !== 'in_progress') {
            return false;
        }

        $activity = $trackActivity[$track] ?? null;
        $raw = is_array($activity) ? ($activity['updated_at'] ?? null) : null;
        if (! is_string($raw) || trim($raw) === '') {
            return false;
        }

        $startedAt = \Carbon\Carbon::parse($raw);
        $now ??= now();

        return $this->businessDays->hasReachedBusinessDays($startedAt, self::SLA_BUSINESS_DAYS, $now);
    }

    /**
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    private function orderHasSelectedService(string $service, array $services, array $serializationServices): bool
    {
        if ($service === ErpOrderStatusService::TRACK_ITAD_SERIALIZATION) {
            return $this->statusService->requiresItadSerializationWorkflow($serializationServices);
        }

        foreach ($services as $label) {
            if ($this->statusService->trackForServiceLabel((string) $label) === $service) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, string>  $currentStatuses
     * @param  list<string>  $services
     * @param  list<string>  $serializationServices
     */
    private function inhouseCrmTracksCompleted(
        array $currentStatuses,
        array $services,
        array $serializationServices,
    ): bool {
        $tracks = [
            ErpOrderStatusService::TRACK_DATA_WIPE,
            ErpOrderStatusService::TRACK_PHYSICAL_DESTRUCTION,
            ErpOrderStatusService::TRACK_BUYBACK,
        ];

        foreach ($tracks as $track) {
            if (! $this->orderHasSelectedService($track, $services, $serializationServices)) {
                continue;
            }
            $status = $currentStatuses[$track] ?? null;
            if (! is_string($status) || ! str_ends_with($status, '_completed')) {
                return false;
            }
        }

        return true;
    }
}
