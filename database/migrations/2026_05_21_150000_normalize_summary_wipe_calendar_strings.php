<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Normalize summary data_wipe_calendar stored as M/D/YYYY text to Y-m-d.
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

                    $fix = function (array &$summary) use (&$changed) {
                        if (! array_key_exists('data_wipe_calendar', $summary)) {
                            return;
                        }
                        $cal = $summary['data_wipe_calendar'];
                        if ($cal === null || $cal === '') {
                            return;
                        }
                        $fixed = $this->normalizeWipeCalendarDate($cal);
                        if ($fixed !== null && $fixed !== $cal) {
                            $summary['data_wipe_calendar'] = $fixed;
                            $changed = true;
                        }
                    };

                    if (isset($detail['summary']) && is_array($detail['summary'])) {
                        $fix($detail['summary']);
                    }
                    if (isset($detail['devices']) && is_array($detail['devices'])) {
                        foreach ($detail['devices'] as &$device) {
                            if (is_array($device['summary'] ?? null)) {
                                $fix($device['summary']);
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

    private function normalizeWipeCalendarDate(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        $s = trim((string) $value);
        if ($s === '') {
            return null;
        }

        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $s, $m)) {
            return $this->isoFromParts((int) $m[1], (int) $m[2], (int) $m[3]);
        }

        if (preg_match(
            '/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)?/i',
            $s,
            $m
        )) {
            $year = (int) $m[3];
            if ($year < 100) {
                $year += $year < 50 ? 2000 : 1900;
            }

            return $this->isoFromParts($year, (int) $m[1], (int) $m[2]);
        }

        if (is_numeric($s) && (float) $s >= 30000) {
            $unix = (int) round(((float) $s - 25569) * 86400);

            return gmdate('Y-m-d', $unix) ?: null;
        }

        $ts = strtotime($s);

        return $ts !== false ? $this->isoFromParts(
            (int) date('Y', $ts),
            (int) date('n', $ts),
            (int) date('j', $ts),
        ) : null;
    }

    private function isoFromParts(int $year, int $partA, int $partB): ?string
    {
        if ($year < 1980 || $year > 2100) {
            return null;
        }
        $month = $partA;
        $day = $partB;
        if ($partA > 12 && $partB >= 1 && $partB <= 12) {
            $day = $partA;
            $month = $partB;
        } elseif ($partB > 12 && $partA >= 1 && $partA <= 12) {
            $month = $partA;
            $day = $partB;
        }
        if ($month < 1 || $month > 12 || $day < 1 || $day > 31) {
            return null;
        }

        return sprintf('%04d-%02d-%02d', $year, $month, $day);
    }

    public function down(): void
    {
        // Non-reversible.
    }
};
