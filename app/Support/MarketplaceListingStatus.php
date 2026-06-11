<?php

namespace App\Support;

final class MarketplaceListingStatus
{
    public const LISTING_ACTIVE = 'Listing Active';

    public const SOLD = 'Sold';

    public const OPTIONS = [
        self::LISTING_ACTIVE,
        self::SOLD,
    ];

    public static function normalize(?string $value): string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '' || $trimmed === '—') {
            return '';
        }
        if (in_array($trimmed, self::OPTIONS, true)) {
            return $trimmed;
        }
        $lower = strtolower($trimmed);
        if ($lower === 'listing active') {
            return self::LISTING_ACTIVE;
        }
        if ($lower === 'sold') {
            return self::SOLD;
        }

        return $trimmed;
    }

    public static function isAllowed(?string $value): bool
    {
        $normalized = self::normalize($value);

        return $normalized === '' || in_array($normalized, self::OPTIONS, true);
    }

    public static function isSold(?string $value): bool
    {
        return self::normalize($value) === self::SOLD;
    }
}
