<?php

namespace App\Support;

use App\Models\Crm\MarketplaceListingStatusOption;

final class MarketplaceListingStatus
{
    public const ACTIVE_LISTING = 'Active Listing';

    public const PENDING_LISTING = 'Pending Listing';

    public const SOLD = 'Sold';

    public const UNLIST = 'Unlist';

    public const OPTIONS = [
        self::ACTIVE_LISTING,
        self::PENDING_LISTING,
        self::SOLD,
    ];

    /**
     * @return list<string>
     */
    public static function options(): array
    {
        try {
            $fromDb = MarketplaceListingStatusOption::query()
                ->orderBy('sort_order')
                ->orderBy('name')
                ->pluck('name')
                ->map(fn ($name) => trim((string) $name))
                ->filter()
                ->values()
                ->all();
            if ($fromDb !== []) {
                return $fromDb;
            }
        } catch (\Throwable) {
            // Migrations may not have run yet.
        }

        return self::OPTIONS;
    }

    public static function normalize(?string $value): string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '' || $trimmed === '—') {
            return '';
        }
        if (in_array($trimmed, self::options(), true)) {
            return $trimmed;
        }
        $lower = strtolower($trimmed);
        if ($lower === 'active listing' || $lower === 'listing active') {
            return self::ACTIVE_LISTING;
        }
        if ($lower === 'pending listing') {
            return self::PENDING_LISTING;
        }
        if ($lower === 'sold') {
            return self::SOLD;
        }

        return $trimmed;
    }

    public static function isAllowed(?string $value): bool
    {
        $normalized = self::normalize($value);

        return $normalized === '' || in_array($normalized, self::options(), true);
    }

    public static function isSold(?string $value): bool
    {
        return self::normalize($value) === self::SOLD;
    }

    public static function isActiveListing(?string $value): bool
    {
        return self::normalize($value) === self::ACTIVE_LISTING;
    }

    public static function isUnlistAction(?string $value): bool
    {
        return strtolower(trim((string) $value)) === strtolower(self::UNLIST);
    }
}
