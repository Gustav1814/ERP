<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Repair summary data_wipe_calendar values stored as invalid YYYY-DD-MM (e.g. 2026-18-05).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('erp_orders')
            ->whereNotNull('crm_payload_json')
            ->orderBy('id')
            ->chunkById(100, function ($orders) {
                foreach ($orders as $order) {
                    $payload = json_decode((string) $order->crm_payload_json, true);
                    if (! is_array($payload)) {
                        continue;
                    }
                    $detail = $payload['inventory_detail'] ?? null;
                    if (! is_array($detail)) {
                        continue;
                    }
                    $changed = false;

                    $repair = function (array &$summary) use (&$changed) {
                        $cal = $summary['data_wipe_calendar'] ?? null;
                        if ($cal === null || $cal === '') {
                            return;
                        }
                        $fixed = $this->repairDateString((string) $cal);
                        if ($fixed !== null && $fixed !== $cal) {
                            $summary['data_wipe_calendar'] = $fixed;
                            $changed = true;
                        }
                    };

                    if (isset($detail['summary']) && is_array($detail['summary'])) {
                        $repair($detail['summary']);
                    }
                    if (isset($detail['devices']) && is_array($detail['devices'])) {
                        foreach ($detail['devices'] as &$device) {
                            if (is_array($device['summary'] ?? null)) {
                                $repair($device['summary']);
                            }
                        }
                        unset($device);
                    }

                    if ($changed) {
                        $payload['inventory_detail'] = $detail;
                        DB::table('erp_orders')->where('id', $order->id)->update([
                            'crm_payload_json' => json_encode($payload),
                            'updated_at' => now(),
                        ]);
                    }
                }
            });
    }

    private function repairDateString(string $value): ?string
    {
        $s = trim($value);
        if ($s === '') {
            return null;
        }
        if (! preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $s, $m)) {
            return null;
        }
        $y = (int) $m[1];
        $a = (int) $m[2];
        $b = (int) $m[3];
        if ($y < 1980 || $y > 2100) {
            return null;
        }
        $month = $a;
        $day = $b;
        if ($a > 12 && $b >= 1 && $b <= 12) {
            $day = $a;
            $month = $b;
        } elseif ($b > 12 && $a >= 1 && $a <= 12) {
            $month = $a;
            $day = $b;
        }
        if ($month < 1 || $month > 12 || $day < 1 || $day > 31) {
            return null;
        }

        return sprintf('%04d-%02d-%02d', $y, $month, $day);
    }

    public function down(): void
    {
        // Non-reversible.
    }
};
