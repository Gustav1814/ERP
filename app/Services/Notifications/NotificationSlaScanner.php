<?php

namespace App\Services\Notifications;

use App\Models\Crm\ErpOrder;
use App\Services\Notifications\NotificationScenarioSlugs;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class NotificationSlaScanner
{
    public function __construct(
        private readonly ErpNotificationDispatcher $dispatcher,
        private readonly BusinessDayCalculator $businessDays,
    ) {}

    public function run(): int
    {
        if (! Schema::hasTable('notification_scenarios') || ! Schema::hasTable('erp_order_status_tracks')) {
            return 0;
        }

        $sent = 0;
        $scenarios = DB::table('notification_scenarios')
            ->where('trigger_type', 'sla')
            ->where('is_enabled', true)
            ->get();

        foreach ($scenarios as $scenario) {
            $sent += $this->scanScenario($scenario);
        }

        $sent += $this->scanPendingInspectionNoNextStep();

        return $sent;
    }

    private function scanPendingInspectionNoNextStep(): int
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return 0;
        }

        $scenario = DB::table('notification_scenarios')
            ->where('slug', NotificationScenarioSlugs::DATA_BEARING_PENDING_INSPECTION)
            ->where('is_enabled', true)
            ->first();

        if (! $scenario) {
            return 0;
        }

        $threshold = (int) ($scenario->sla_business_days ?? 0);
        if ($threshold <= 0) {
            return 0;
        }

        $rows = DB::table('erp_order_inventory_summary_rows as rows')
            ->join('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->whereNull('orders.deleted_at')
            ->where('rows.data_classification', 'data_bearing')
            ->where(function ($query): void {
                $query->whereNull('rows.next_step')
                    ->orWhereRaw("TRIM(rows.next_step) = ''");
            })
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary'])
            ->select([
                'rows.id as summary_row_id',
                'rows.order_id',
                'rows.created_at',
                'orders.id as erp_order_id',
                'orders.source_order_id',
            ])
            ->get();

        $sent = 0;
        $now = now();
        $slug = NotificationScenarioSlugs::DATA_BEARING_PENDING_INSPECTION;

        foreach ($rows as $row) {
            $startedAt = Carbon::parse($row->created_at ?? $now);
            if (! $this->businessDays->hasReachedBusinessDays($startedAt, $threshold, $now)) {
                continue;
            }

            $days = $this->businessDays->businessDaysBetween($startedAt, $now);
            $lineOrderId = trim((string) ($row->order_id ?? ''));
            $sourceOrderId = trim((string) ($row->source_order_id ?? ''));
            $dedupeKey = sprintf('sla:%s:row:%d', $slug, (int) $row->summary_row_id);

            $sent += $this->dispatcher->dispatch($slug, [
                'source_order_id' => $sourceOrderId !== '' ? $sourceOrderId : ('#'.$row->erp_order_id),
                'erp_order_id' => (int) $row->erp_order_id,
                'order_id' => $lineOrderId !== '' ? $lineOrderId : ('row-'.$row->summary_row_id),
                'summary_row_id' => (int) $row->summary_row_id,
                'days' => $days,
            ], $dedupeKey);
        }

        return $sent;
    }

    private function scanScenario(object $scenario): int
    {
        $track = trim((string) ($scenario->sla_track ?? ''));
        $status = trim((string) ($scenario->sla_status ?? ''));
        $threshold = (int) ($scenario->sla_business_days ?? 0);
        $slug = (string) $scenario->slug;

        if ($track === '' || $status === '' || $threshold <= 0 || $slug === '') {
            return 0;
        }

        $rows = DB::table('erp_order_status_tracks as tracks')
            ->join('erp_orders as orders', 'orders.id', '=', 'tracks.erp_order_id')
            ->whereNull('orders.deleted_at')
            ->where('tracks.track', $track)
            ->where('tracks.status', $status)
            ->select([
                'orders.id as erp_order_id',
                'orders.source_order_id',
                'orders.company_id',
                'tracks.updated_at_from_payload',
                'tracks.updated_at',
            ])
            ->get();

        $sent = 0;
        $now = now();

        foreach ($rows as $row) {
            $startedAt = $this->resolveStatusStartedAt($row);
            if (! $this->businessDays->hasReachedBusinessDays($startedAt, $threshold, $now)) {
                continue;
            }

            $days = $this->businessDays->businessDaysBetween($startedAt, $now);
            $sourceOrderId = trim((string) ($row->source_order_id ?? ''));
            $dedupeKey = sprintf('sla:%s:order:%d', $slug, (int) $row->erp_order_id);

            $sent += $this->dispatcher->dispatch($slug, [
                'source_order_id' => $sourceOrderId !== '' ? $sourceOrderId : ('#'.$row->erp_order_id),
                'erp_order_id' => (int) $row->erp_order_id,
                'days' => $days,
            ], $dedupeKey);
        }

        return $sent;
    }

    private function resolveStatusStartedAt(object $row): Carbon
    {
        $raw = $row->updated_at_from_payload ?? $row->updated_at ?? null;
        if ($raw) {
            return Carbon::parse($raw);
        }

        return now();
    }

    public function notifySortingComplete(ErpOrder $order): void
    {
        $this->dispatcher->dispatch(NotificationScenarioSlugs::SORTING_COMPLETE_SERIALIZATION, [
            'source_order_id' => (string) ($order->source_order_id ?? $order->id),
            'erp_order_id' => (int) $order->id,
        ], sprintf('event:sorting_complete:order:%d', (int) $order->id));
    }

    public function notifyNewPickup(ErpOrder $order): void
    {
        $this->notifyNewErpOrder($order);
    }

    public function notifyNewErpOrder(ErpOrder $order): void
    {
        $this->dispatcher->dispatch(NotificationScenarioSlugs::NEW_ERP_ORDER_ADDED, [
            'source_order_id' => (string) ($order->source_order_id ?? $order->id),
            'erp_order_id' => (int) $order->id,
        ], sprintf('event:new_erp_order:order:%d', (int) $order->id));
    }

    public function notifyReturnAdded(string $orderId): void
    {
        $this->dispatcher->dispatch(NotificationScenarioSlugs::RETURN_ADDED, [
            'source_order_id' => $orderId,
            'order_id' => $orderId,
        ], sprintf('event:return_added:%s:%s', strtolower($orderId), now()->toDateString()));
    }

    public function notifyMarketplaceItemUnlisted(
        ErpOrder $order,
        string $lineOrderId,
        string $unlistReason,
        ?int $summaryRowId = null,
    ): void {
        $sourceOrderId = trim((string) ($order->source_order_id ?? ''));
        $lineOrderId = trim($lineOrderId);
        $unlistReason = trim($unlistReason);
        if ($unlistReason === '') {
            return;
        }

        $context = [
            'source_order_id' => $sourceOrderId !== '' ? $sourceOrderId : ('#'.$order->id),
            'erp_order_id' => (int) $order->id,
            'order_id' => $lineOrderId !== '' ? $lineOrderId : $sourceOrderId,
            'unlist_reason' => $unlistReason,
        ];
        if ($summaryRowId !== null && $summaryRowId > 0) {
            $context['summary_row_id'] = $summaryRowId;
        }

        $dedupeKey = sprintf(
            'event:marketplace_unlisted:order:%d:line:%s:%s',
            (int) $order->id,
            strtolower($lineOrderId !== '' ? $lineOrderId : 'row'),
            now()->format('Y-m-d-His'),
        );

        $this->dispatcher->dispatch(NotificationScenarioSlugs::MARKETPLACE_ITEM_UNLISTED, $context, $dedupeKey);
    }
}
