<?php

namespace App\Services\Notifications;

use App\Models\Crm\ErpOrder;

class NotificationLinkResolver
{
    /**
     * @param  array<string, scalar|null>  $context
     */
    public function resolve(string $slug, array $context): ?string
    {
        $erpOrderId = (int) ($context['erp_order_id'] ?? 0);
        if ($erpOrderId > 0) {
            $path = 'orders/'.$erpOrderId;
            $summaryRowId = (int) ($context['summary_row_id'] ?? 0);
            if ($summaryRowId > 0) {
                $path .= '?summary_row_id='.$summaryRowId;
            }

            return $path;
        }

        if ($slug === NotificationScenarioSlugs::RETURN_ADDED) {
            return $this->resolveReturnOrderLink($context);
        }

        return 'orders';
    }

    public function absoluteUrl(string $hashPath): string
    {
        $base = rtrim((string) config('app.url'), '/');
        $path = ltrim($hashPath, '#/');

        return $base.'/#/'.$path;
    }

    /**
     * @param  array<string, scalar|null>  $context
     */
    private function resolveReturnOrderLink(array $context): string
    {
        $orderId = trim((string) ($context['order_id'] ?? $context['source_order_id'] ?? ''));
        if ($orderId === '') {
            return 'orders';
        }

        $erpId = ErpOrder::query()
            ->where('source_order_id', $orderId)
            ->value('id');

        if ($erpId) {
            return 'orders/'.(int) $erpId;
        }

        return 'orders';
    }
}
