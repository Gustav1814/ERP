<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Row-level push must not set order.marketplace_pushed_at. Clear the order timestamp
 * when only some rows are stamped so order-level and row-level workflows stay separate.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('erp_orders')
            ->whereNotNull('marketplace_pushed_at')
            ->whereNotNull('crm_payload_json')
            ->orderBy('id')
            ->chunkById(100, function ($orders) {
                foreach ($orders as $order) {
                    $payload = json_decode((string) $order->crm_payload_json, true);
                    if (! is_array($payload)) {
                        continue;
                    }

                    $devices = $payload['inventory_detail']['devices'] ?? null;
                    if (! is_array($devices) || $devices === []) {
                        continue;
                    }

                    $counts = $this->marketplacePushCounts($devices);
                    if ($counts['total'] === 0) {
                        continue;
                    }

                    if ($counts['pushed'] > 0 && $counts['pushed'] < $counts['total']) {
                        DB::table('erp_orders')->where('id', $order->id)->update([
                            'marketplace_pushed_at' => null,
                            'updated_at' => now(),
                        ]);
                    }
                }
            });
    }

    /**
     * @param  array<int, mixed>  $devices
     * @return array{total: int, pushed: int}
     */
    private function marketplacePushCounts(array $devices): array
    {
        $total = 0;
        $pushed = 0;

        foreach ($devices as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            if (is_array($summaries) && $summaries !== []) {
                foreach ($summaries as $summary) {
                    if (! is_array($summary)) {
                        continue;
                    }
                    $total++;
                    if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) !== '') {
                        $pushed++;
                    }
                }
            } elseif (isset($device['summary']) && is_array($device['summary'])) {
                $total++;
                if (trim((string) ($device['summary']['marketplace_pushed_at'] ?? '')) !== '') {
                    $pushed++;
                }
            }
        }

        return ['total' => $total, 'pushed' => $pushed];
    }
};
