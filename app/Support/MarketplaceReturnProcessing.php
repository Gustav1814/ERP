<?php

namespace App\Support;

final class MarketplaceReturnProcessing
{
    public static function isReturnProcessingOrderId(?string $orderId): bool
    {
        $trimmed = trim((string) $orderId);

        return $trimmed !== '' && preg_match('/-R\d+$/i', $trimmed) === 1;
    }

    public static function stripReturnOrderIdSuffix(string $orderId): string
    {
        $trimmed = trim($orderId);
        if ($trimmed === '') {
            return '';
        }

        return preg_replace('/-R\d+$/i', '', $trimmed) ?? $trimmed;
    }

    public static function buildReturnProcessedOrderId(string $baseOrderId, int $returnCount): string
    {
        return $baseOrderId.'-R'.max(1, $returnCount);
    }
}
