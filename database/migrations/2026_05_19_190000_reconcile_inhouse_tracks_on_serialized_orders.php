<?php

use App\Enums\ErpOrderStatus;
use App\Services\Crm\ErpOrderStatusService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Ensures every order that has finished serialization shows up in the right inhouse
 * queue. Re-runs the new reconcile pass over current_statuses so that data wipe,
 * physical destruction, and buyback tracks are bootstrapped to `_scheduled` when the
 * matching service was selected but the track was never initialized.
 */
return new class extends Migration
{
    public function up(): void
    {
        $statusService = app(ErpOrderStatusService::class);

        DB::table('erp_orders')
            ->whereNotNull('current_statuses')
            ->orderBy('id')
            ->chunkById(200, function ($orders) use ($statusService) {
                foreach ($orders as $order) {
                    $raw = json_decode((string) $order->current_statuses, true);
                    if (! is_array($raw)) {
                        continue;
                    }

                    $current = $statusService->normalizeCurrentStatuses($raw);
                    if (($current[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null)
                        !== ErpOrderStatus::SerializationCompleted->value
                    ) {
                        continue;
                    }

                    $payload = json_decode((string) $order->crm_payload_json, true);
                    $manual = is_array($payload['manual'] ?? null) ? $payload['manual'] : [];
                    $services = (array) ($manual['services'] ?? []);
                    $serializationServices = (array) ($manual['serialization_services'] ?? []);

                    if ($services === [] && $serializationServices === []) {
                        continue;
                    }

                    $reconciled = $statusService->reconcileCurrentStatuses($current, $services, $serializationServices);
                    if (json_encode($reconciled) === json_encode($current)) {
                        continue;
                    }

                    $flat = $statusService->flattenCurrentStatuses($reconciled);

                    DB::table('erp_orders')->where('id', $order->id)->update([
                        'current_statuses' => json_encode($reconciled),
                        'statuses' => json_encode($flat),
                        'status' => $statusService->displayStatus($reconciled),
                        'updated_at' => now(),
                    ]);
                }
            });
    }

    public function down(): void
    {
        // Non-reversible data normalization.
    }
};
