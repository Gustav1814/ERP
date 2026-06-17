<?php

namespace App\Console\Commands;

use App\Models\Crm\ErpOrder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CheckOrderRelationalTables extends Command
{
    protected $signature = 'erp:check-order-relational';

    protected $description = 'Compare normalized ERP order table counts against the current JSON-backed order data.';

    public function handle(): int
    {
        if (! Schema::hasColumn('erp_orders', 'crm_payload_json')) {
            return $this->handleRelationalOnlyCheck();
        }

        $expected = [
            'orders' => ErpOrder::withTrashed()->count(),
            'summary_rows' => 0,
            'rough_summary_lines' => 0,
            'certificates' => 0,
            'order_media' => 0,
        ];

        ErpOrder::withTrashed()->orderBy('id')->chunkById(100, function ($orders) use (&$expected): void {
            foreach ($orders as $order) {
                $payload = (array) ($this->rawJsonAttribute($order, 'crm_payload_json') ?? []);
                $inventory = (array) data_get($payload, 'inventory_detail', []);
                $expected['summary_rows'] += $this->summaryRowCount($inventory);
                $expected['rough_summary_lines'] += count((array) data_get($inventory, 'rough_summary.lines', []));
                $expected['certificates'] += count((array) ($inventory['certificates'] ?? []));
                $expected['order_media'] += count((array) ($this->rawJsonAttribute($order, 'pickup_photos_json') ?? []));
                $expected['order_media'] += count((array) ($this->rawJsonAttribute($order, 'attachments_json') ?? []));
            }
        });

        $actual = [
            'orders' => DB::table('erp_order_manual_details')->count(),
            'flat_payloads' => DB::table('erp_order_flat_payloads')->count(),
            'inventory_details' => DB::table('erp_order_inventory_details')->count(),
            'summary_rows' => DB::table('erp_order_inventory_summary_rows')->count(),
            'rough_summary_lines' => DB::table('erp_order_rough_summary_lines')->count(),
            'certificates' => DB::table('erp_order_certificates')->count(),
            'order_media' => DB::table('erp_order_media')->count(),
        ];

        $checks = [
            ['Orders -> manual details', $expected['orders'], $actual['orders']],
            ['Orders -> flat payload rows', $expected['orders'], $actual['flat_payloads']],
            ['Orders -> inventory details', $expected['orders'], $actual['inventory_details']],
            ['Summary rows', $expected['summary_rows'], $actual['summary_rows']],
            ['Rough summary lines', $expected['rough_summary_lines'], $actual['rough_summary_lines']],
            ['Certificates', $expected['certificates'], $actual['certificates']],
            ['Pickup photos + attachments', $expected['order_media'], $actual['order_media']],
        ];

        $failed = false;
        foreach ($checks as [$label, $expect, $got]) {
            $ok = (int) $expect === (int) $got;
            $failed = $failed || ! $ok;
            $this->line(sprintf(
                '%-32s expected=%-8d actual=%-8d %s',
                $label,
                $expect,
                $got,
                $ok ? 'OK' : 'MISMATCH',
            ));
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    private function handleRelationalOnlyCheck(): int
    {
        $expectedOrders = ErpOrder::withTrashed()->count();
        $checks = [
            ['Orders -> manual details', $expectedOrders, DB::table('erp_order_manual_details')->count()],
            ['Orders -> flat payload rows', $expectedOrders, DB::table('erp_order_flat_payloads')->count()],
            ['Orders -> inventory details', $expectedOrders, DB::table('erp_order_inventory_details')->count()],
        ];

        $failed = false;
        foreach ($checks as [$label, $expect, $got]) {
            $ok = (int) $expect === (int) $got;
            $failed = $failed || ! $ok;
            $this->line(sprintf(
                '%-32s expected=%-8d actual=%-8d %s',
                $label,
                $expect,
                $got,
                $ok ? 'OK' : 'MISMATCH',
            ));
        }

        foreach ([
            'Summary rows' => 'erp_order_inventory_summary_rows',
            'Rough summary lines' => 'erp_order_rough_summary_lines',
            'Certificates' => 'erp_order_certificates',
            'Pickup photos + attachments' => 'erp_order_media',
            'Status tracks' => 'erp_order_status_tracks',
            'Legacy scalar archive' => 'erp_order_payload_attributes',
        ] as $label => $table) {
            $this->line(sprintf('%-32s rows=%d', $label, Schema::hasTable($table) ? DB::table($table)->count() : 0));
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    private function summaryRowCount(array $inventory): int
    {
        $count = 0;
        foreach ((array) ($inventory['devices'] ?? []) as $device) {
            if (! is_array($device)) {
                continue;
            }

            $summaries = $device['summaries'] ?? null;
            $summaryRows = is_array($summaries) && $summaries !== []
                ? array_values(array_filter($summaries, fn ($summary) => is_array($summary)))
                : [(array) ($device['summary'] ?? [])];

            foreach ($summaryRows as $summary) {
                if ($this->hasSummarySignal((array) $device, (array) $summary)) {
                    $count++;
                }
            }
        }

        if ($count === 0 && $this->hasSummarySignal([], (array) ($inventory['summary'] ?? []))) {
            return 1;
        }

        return $count;
    }

    private function hasSummarySignal(array $device, array $summary): bool
    {
        foreach ([
            'order_id',
            'location',
            'part_number',
            'device_type',
            'serial_number',
            'model_type',
            'processor',
            'gpu',
            'ram',
            'storage',
            'os',
            'battery_health',
            'display',
            'touch',
            'cosmetic_condition_grade',
            'notes',
            'next_step',
            'pk_status',
            'asin',
        ] as $key) {
            if (trim((string) ($summary[$key] ?? '')) !== '') {
                return true;
            }
        }

        return trim((string) ($device['inventory_type'] ?? '')) !== ''
            || trim((string) ($device['inventory_number'] ?? '')) !== '';
    }

    private function rawJsonAttribute(ErpOrder $order, string $key): mixed
    {
        if (! Schema::hasColumn('erp_orders', $key)) {
            return null;
        }

        $raw = $order->getRawOriginal($key);
        if ($raw === null || $raw === '') {
            return null;
        }
        if (is_array($raw)) {
            return $raw;
        }
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);

            return json_last_error() === JSON_ERROR_NONE ? $decoded : null;
        }

        return null;
    }
}
