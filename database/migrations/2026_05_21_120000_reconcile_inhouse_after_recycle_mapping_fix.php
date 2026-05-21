<?php

use App\Enums\ErpOrderStatus;
use App\Services\Crm\ErpOrderStatusService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Reconcile serialized orders after Recycle no longer maps to physical_destruction.
 * Removes stale physical_destruction (and other unselected inhouse) tracks from stored status JSON.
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

                    $reconciled = $statusService->reconcileCurrentStatuses($current, $services, $serializationServices);
                    $filtered = $statusService->filterInhouseTracksBySelectedServices(
                        $reconciled,
                        $services,
                        $serializationServices,
                    );

                    if (json_encode($filtered) === json_encode($current)
                        && json_encode($filtered) === json_encode($reconciled)) {
                        continue;
                    }

                    $flat = $statusService->flattenCurrentStatuses($filtered);

                    DB::table('erp_orders')->where('id', $order->id)->update([
                        'current_statuses' => json_encode($filtered),
                        'statuses' => json_encode($flat),
                        'status' => $statusService->displayStatus($filtered),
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
