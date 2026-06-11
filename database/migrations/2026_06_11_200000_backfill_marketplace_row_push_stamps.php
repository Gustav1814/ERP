<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Orders pushed before per-row marketplace stamps stored only order.marketplace_pushed_at.
 * Stamp every summary row on those legacy orders so Pending Processing keeps working.
 *
 * Skips orders that already have any row-level push stamp (partial row-push workflow).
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

                    $inventoryDetail = $payload['inventory_detail'] ?? null;
                    if (! is_array($inventoryDetail)) {
                        continue;
                    }

                    $devices = $inventoryDetail['devices'] ?? null;
                    if (! is_array($devices) || $devices === []) {
                        continue;
                    }

                    if ($this->devicesHaveRowLevelPushStamps($devices)) {
                        continue;
                    }

                    $pushedIso = Carbon::parse((string) $order->marketplace_pushed_at)->toIso8601String();
                    $pushedBy = 'Legacy marketplace push';

                    $devices = $this->stampDevices($devices, $pushedIso, $pushedBy);
                    $inventoryDetail['devices'] = $devices;
                    $payload['inventory_detail'] = $inventoryDetail;

                    DB::table('erp_orders')->where('id', $order->id)->update([
                        'crm_payload_json' => json_encode($payload),
                        'updated_at' => now(),
                    ]);
                }
            });
    }

  /**
   * @param  array<int, mixed>  $devices
   */
    private function devicesHaveRowLevelPushStamps(array $devices): bool
    {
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
                    if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) !== '') {
                        return true;
                    }
                }
            } elseif (isset($device['summary']) && is_array($device['summary'])) {
                if (trim((string) ($device['summary']['marketplace_pushed_at'] ?? '')) !== '') {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * @param  array<int, mixed>  $devices
     * @return array<int, mixed>
     */
    private function stampDevices(array $devices, string $pushedIso, string $pushedBy): array
    {
        foreach ($devices as $deviceIndex => $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            if (is_array($summaries) && $summaries !== []) {
                foreach ($summaries as $summaryIndex => $summary) {
                    if (! is_array($summary)) {
                        continue;
                    }
                    if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) === '') {
                        $summary['marketplace_pushed_at'] = $pushedIso;
                        $summary['marketplace_pushed_by'] = $pushedBy;
                    }
                    $summaries[$summaryIndex] = $summary;
                }
                $device['summaries'] = $summaries;
            } elseif (isset($device['summary']) && is_array($device['summary'])) {
                $summary = $device['summary'];
                if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) === '') {
                    $summary['marketplace_pushed_at'] = $pushedIso;
                    $summary['marketplace_pushed_by'] = $pushedBy;
                }
                $device['summary'] = $summary;
            }
            $devices[$deviceIndex] = $device;
        }

        return $devices;
    }
};
