<?php

namespace App\Services\Crm;

use App\Support\MarketplaceListingStatus;
use App\Support\MarketplacePkStatus;
use App\Support\MarketplaceServiceExclusion;

/**
 * Pure Marketplace dashboard classification helpers (row stages, exclusions, order readiness).
 */
class MarketplaceDashboardClassifier
{
    /** @var list<string> */
    public const ROW_STAGES = [
        'pending_processing',
        'processed',
        'listed',
        'sold',
        'returns',
        'pulled',
        'lost',
        'excluded',
    ];

    /** @var list<string> */
    private const LISTED_PK_STATUSES = [
        'fba listing created',
        'fbm listing created',
        'other markets - listed',
    ];

    public function __construct(private readonly ItadDashboardClassifier $itadClassifier) {}

    /**
     * @param  array<string, string>  $currentStatuses
     */
    public function sortingComplete(array $currentStatuses): bool
    {
        return $this->itadClassifier->sortingComplete($currentStatuses);
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<string>  $orderServices
     */
    public function classifyRowStage(array $row, array $orderServices): ?string
    {
        if ($this->rowIsExcluded($row, $orderServices)) {
            return 'excluded';
        }

        if ($this->rowIsReturned($row)) {
            return 'returns';
        }

        if ($this->rowIsLost($row)) {
            return 'lost';
        }

        if ($this->rowIsPulled($row)) {
            return 'pulled';
        }

        if ($this->rowIsSold($row)) {
            return 'sold';
        }

        if ($this->rowIsListed($row)) {
            return 'listed';
        }

        if ($this->rowIsProcessed($row)) {
            return 'processed';
        }

        if ($this->rowIsPendingProcessing($row)) {
            return 'pending_processing';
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
        return $this->itadClassifier->orderMarketplaceReady(
            $currentStatuses,
            $services,
            $serializationServices,
            $summaryTableLocked,
        );
    }

    /**
     * @param  array<string, mixed>  $row
     * @param  list<string>  $orderServices
     */
    public function rowIsExcluded(array $row, array $orderServices): bool
    {
        $deviceType = trim((string) ($row['device_type'] ?? $row['inventory_type'] ?? ''));
        $dataClassification = trim((string) ($row['data_classification'] ?? ''));

        if (
            $this->orderHasService($orderServices, MarketplaceServiceExclusion::LAPTOP_PHYSICAL_DESTRUCTION_SERVICE)
            && MarketplaceServiceExclusion::isLaptopInventoryType($deviceType)
        ) {
            return true;
        }

        $classification = $dataClassification !== ''
            ? $dataClassification
            : MarketplaceServiceExclusion::dataClassificationForDeviceType($deviceType);

        if (
            $this->orderHasService($orderServices, MarketplaceServiceExclusion::NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE)
            && MarketplaceServiceExclusion::isNonDataBearing($classification)
        ) {
            return true;
        }

        return false;
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsReturned(array $row): bool
    {
        return $this->truthyFlag($row['returned'] ?? false);
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsLost(array $row): bool
    {
        return $this->truthyFlag($row['lost'] ?? false);
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsPulled(array $row): bool
    {
        return $this->truthyFlag($row['pulled'] ?? false);
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsPushed(array $row): bool
    {
        return trim((string) ($row['marketplace_pushed_at'] ?? '')) !== '';
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsProcessed(array $row): bool
    {
        return trim((string) ($row['marketplace_processed_at'] ?? '')) !== '';
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsSold(array $row): bool
    {
        return MarketplaceListingStatus::isSold((string) ($row['marketplace_listing_status'] ?? ''));
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsListed(array $row): bool
    {
        if (! $this->rowIsProcessed($row)) {
            return false;
        }

        return MarketplaceListingStatus::isActiveListing((string) ($row['marketplace_listing_status'] ?? ''));
    }

    /** @param  array<string, mixed>  $row */
    public function rowIsPendingProcessing(array $row): bool
    {
        if (! $this->rowIsPushed($row)) {
            return false;
        }

        if ($this->rowIsProcessed($row)) {
            return false;
        }

        return ! $this->pkStatusIsListed((string) ($row['pk_status'] ?? ''));
    }

    public function pkStatusIsListed(string $value): bool
    {
        $normalized = strtolower(MarketplacePkStatus::normalize($value));

        return $normalized !== '' && in_array($normalized, self::LISTED_PK_STATUSES, true);
    }

    /**
     * @param  list<string>  $services
     */
    private function orderHasService(array $services, string $serviceName): bool
    {
        foreach ($services as $service) {
            if (strcasecmp(trim((string) $service), $serviceName) === 0) {
                return true;
            }
        }

        return false;
    }

    private function truthyFlag(mixed $value): bool
    {
        if ($value === true || $value === 1 || $value === '1') {
            return true;
        }

        return false;
    }
}
