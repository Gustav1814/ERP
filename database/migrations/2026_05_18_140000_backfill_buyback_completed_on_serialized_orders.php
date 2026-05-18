<?php

use App\Enums\ErpOrderStatus;
use App\Services\Crm\ErpOrderStatusService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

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
                    if (($current['serialization'] ?? null) !== ErpOrderStatus::SerializationCompleted->value) {
                        continue;
                    }
                    if (! array_key_exists('buyback', $current)) {
                        continue;
                    }

                    $buyback = $current['buyback'];
                    if ($buyback === ErpOrderStatus::BuybackCompleted->value) {
                        continue;
                    }

                    $current['buyback'] = ErpOrderStatus::BuybackCompleted->value;
                    $flat = $statusService->flattenCurrentStatuses($current);

                    DB::table('erp_orders')->where('id', $order->id)->update([
                        'current_statuses' => json_encode($current),
                        'statuses' => json_encode($flat),
                        'status' => $statusService->primaryStatus($flat),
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
