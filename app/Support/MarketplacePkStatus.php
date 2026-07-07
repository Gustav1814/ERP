<?php

namespace App\Support;

use App\Models\Crm\MarketplacePkStatusOption;

final class MarketplacePkStatus
{
    /** Defaults when the options table is empty (e.g. before migration). */
    public const DEFAULT_OPTIONS = [
        'FBA Listing Created',
        'FBM Listing Created',
        'Other Markets - listed',
        'eBay with Issues',
        'Move to Recycle',
        'UAE',
        'Sold Wholesale',
    ];

    public static function values(): array
    {
        $fromDb = MarketplacePkStatusOption::query()
            ->orderBy('sort_order')
            ->orderBy('name')
            ->pluck('name')
            ->map(fn ($name) => trim((string) $name))
            ->filter()
            ->values()
            ->all();

        return $fromDb !== [] ? $fromDb : self::DEFAULT_OPTIONS;
    }

    public static function normalize(?string $value): string
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '' || $trimmed === '—') {
            return '';
        }
        if (in_array($trimmed, self::values(), true)) {
            return $trimmed;
        }
        $aliases = [
            'other markets - listed' => 'Other Markets - listed',
            'Other Markets - Listed' => 'Other Markets - listed',
            'sold wholesale' => 'Sold Wholesale',
            'SOLD Wholesale' => 'Sold Wholesale',
            'ebay with issues' => 'eBay with Issues',
            'move to recycle' => 'Move to Recycle',
            'fba listing created' => 'FBA Listing Created',
            'fbm listing created' => 'FBM Listing Created',
            'uae' => 'UAE',
        ];
        if (isset($aliases[$trimmed])) {
            return $aliases[$trimmed];
        }
        $lower = strtolower($trimmed);
        if (isset($aliases[$lower])) {
            return $aliases[$lower];
        }

        return $trimmed;
    }

    public static function isAllowed(?string $value): bool
    {
        $normalized = self::normalize($value);
        if ($normalized === '') {
            return true;
        }

        return in_array($normalized, self::values(), true);
    }

  /** PK statuses that place a row on the Listed queue until unlisted. */
    public const LISTED_PK_STATUSES = [
        'FBA Listing Created',
        'FBM Listing Created',
        'Other Markets - listed',
    ];

    public static function isListedPkStatus(?string $value): bool
    {
        $normalized = self::normalize($value);

        return $normalized !== '' && in_array($normalized, self::LISTED_PK_STATUSES, true);
    }
}
