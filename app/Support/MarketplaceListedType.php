<?php

namespace App\Support;

use App\Models\Crm\MarketplaceListedTypeOption;

final class MarketplaceListedType
{
    public const FBA = 'FBA';

    public const FBM = 'FBM';

    public const EBAY_OTHERS = 'eBay/Others';

    public const OPTIONS = [
        self::FBA,
        self::FBM,
        self::EBAY_OTHERS,
    ];

    /**
     * @return list<string>
     */
    public static function options(): array
    {
        try {
            $fromDb = MarketplaceListedTypeOption::query()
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
        if ($lower === 'fba') {
            return self::FBA;
        }
        if ($lower === 'fbm') {
            return self::FBM;
        }
        if ($lower === 'ebay/others' || $lower === 'ebay others' || $lower === 'ebay') {
            return self::EBAY_OTHERS;
        }

        return $trimmed;
    }

    public static function isAllowed(?string $value): bool
    {
        $normalized = self::normalize($value);

        return $normalized === '' || in_array($normalized, self::options(), true);
    }

    public static function requiresShipment(?string $value): bool
    {
        return self::normalize($value) === self::FBA;
    }
}
