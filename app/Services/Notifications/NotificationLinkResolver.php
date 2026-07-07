<?php

namespace App\Services\Notifications;

use App\Models\Crm\ErpOrder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class NotificationLinkResolver
{
    /**
     * @param  array<string, scalar|null>  $context
     */
    public function resolve(string $slug, array $context): ?string
    {
        if ($slug === NotificationScenarioSlugs::NEW_ERP_ORDER_ADDED) {
            return 'serialization/scheduled';
        }

        if ($slug === NotificationScenarioSlugs::MARKETPLACE_ITEM_UNLISTED) {
            $erpOrderId = (int) ($context['erp_order_id'] ?? 0);
            if ($erpOrderId > 0) {
                return 'marketplace/pending-processing/'.$erpOrderId;
            }
        }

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

        return null;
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
    private function resolveReturnOrderLink(array $context): ?string
    {
        $orderId = trim((string) ($context['order_id'] ?? $context['source_order_id'] ?? ''));
        if ($orderId === '') {
            return null;
        }

        $erpId = ErpOrder::query()
            ->where('source_order_id', $orderId)
            ->value('id');

        if ($erpId) {
            return 'orders/'.(int) $erpId;
        }

        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            $summaryRow = DB::table('erp_order_inventory_summary_rows')
                ->where('order_id', $orderId)
                ->select(['erp_order_id', 'id'])
                ->first();

            if ($summaryRow && (int) ($summaryRow->erp_order_id ?? 0) > 0) {
                $path = 'orders/'.(int) $summaryRow->erp_order_id;
                if ((int) ($summaryRow->id ?? 0) > 0) {
                    $path .= '?summary_row_id='.(int) $summaryRow->id;
                }

                return $path;
            }
        }

        return null;
    }
}
