<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use App\Services\Notifications\NotificationSlaScanner;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReturnsTrackingSyncService
{
    public function __construct(
        private readonly NotificationSlaScanner $notificationScanner,
    ) {}

    /**
     * Mark serialization (summary) rows as returned for an HB order id from hb_im Returns tracking.
     *
     * @return array{status: string, updated_rows: int, created: bool, order_id: string}
     */
    public function sync(string $orderId, int $returned = 1, ?string $returnedDate = null): array
    {
        $orderId = trim($orderId);
        if ($orderId === '') {
            throw new \InvalidArgumentException('order_id is required.');
        }

        if (! str_starts_with(strtoupper($orderId), 'HB')) {
            return [
                'status' => 'skipped',
                'updated_rows' => 0,
                'created' => false,
                'order_id' => $orderId,
            ];
        }

        if (
            ! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')
        ) {
            throw new \RuntimeException('Serialization table is not ready for returns sync.');
        }

        $hasReturnCount = Schema::hasColumn('erp_order_inventory_summary_rows', 'return_count');

        $returnedFlag = $returned > 0 ? 1 : 0;
        $date = $this->resolveReturnedDate($returnedDate);
        $now = now();

        $matchingIds = $this->matchingSummaryRowIds($orderId);
        if ($matchingIds !== []) {
            $updatePayload = [
                'returned' => $returnedFlag,
                'returned_date' => $returnedFlag ? $date : null,
                'updated_at' => $now,
            ];
            if ($returnedFlag > 0 && $hasReturnCount) {
                $updatePayload['return_count'] = DB::raw('COALESCE(return_count, 0) + 1');
            }

            $updated = DB::table('erp_order_inventory_summary_rows')
                ->whereIn('id', $matchingIds)
                ->update($updatePayload);

            if ($returnedFlag > 0 && $updated > 0) {
                $this->notificationScanner->notifyReturnAdded($orderId);
            }

            return [
                'status' => 'updated',
                'updated_rows' => (int) $updated,
                'created' => false,
                'order_id' => $orderId,
            ];
        }

        $erpOrder = $this->resolveErpOrder($orderId);
        if (! $erpOrder) {
            return [
                'status' => 'order_not_found',
                'updated_rows' => 0,
                'created' => false,
                'order_id' => $orderId,
            ];
        }

        $nextIndex = (int) DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $erpOrder->id)
            ->where('source_kind', 'summary_table')
            ->max('row_index');

        $insertPayload = [
            'erp_order_id' => $erpOrder->id,
            'company_id' => $erpOrder->company_id,
            'source_order_id' => $erpOrder->source_order_id,
            'source_kind' => 'summary_table',
            'inventory_type' => 'Laptop',
            'device_type' => 'Laptop',
            'data_classification'=>'data_bearing',
            'row_index' => $nextIndex + 1,
            'order_id' => $orderId,
            'returned' => $returnedFlag,
            'returned_date' => $returnedFlag ? $date : null,
            'created_at' => $now,
            'updated_at' => $now,
        ];
        if ($hasReturnCount) {
            $insertPayload['return_count'] = $returnedFlag > 0 ? 1 : 0;
        }

        DB::table('erp_order_inventory_summary_rows')->insert($insertPayload);

        if ($returnedFlag > 0) {
            $this->notificationScanner->notifyReturnAdded($orderId);
        }

        return [
            'status' => 'created',
            'updated_rows' => 1,
            'created' => true,
            'order_id' => $orderId,
        ];
    }

    /**
     * @return list<int>
     */
    private function matchingSummaryRowIds(string $orderId): array
    {
        $normalized = strtolower(trim($orderId));
        if ($normalized === '') {
            return [];
        }

        return DB::table('erp_order_inventory_summary_rows')
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->where(function ($query) use ($normalized) {
                $query->whereRaw('LOWER(order_id) = ?', [$normalized]);
                if (! str_contains($normalized, '-')) {
                    $query->orWhereRaw('LOWER(order_id) LIKE ?', [$normalized.'-%']);
                }
            })
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    private function resolveErpOrder(string $orderId): ?ErpOrder
    {
        $candidates = array_values(array_unique(array_filter([
            $orderId,
            str_contains($orderId, '-') ? explode('-', $orderId, 2)[0] : null,
        ])));

        foreach ($candidates as $candidate) {
            $order = ErpOrder::query()
                ->whereNull('deleted_at')
                ->where('source_order_id', $candidate)
                ->first();
            if ($order) {
                return $order;
            }
        }

        $base = str_contains($orderId, '-') ? explode('-', $orderId, 2)[0] : $orderId;

        return ErpOrder::query()
            ->whereNull('deleted_at')
            ->where('source_order_id', 'like', $base.'%')
            ->orderBy('id')
            ->first();
    }

    private function resolveReturnedDate(?string $returnedDate): string
    {
        if ($returnedDate !== null && trim($returnedDate) !== '') {
            return Carbon::parse($returnedDate)->toDateString();
        }

        return now()->toDateString();
    }
}
