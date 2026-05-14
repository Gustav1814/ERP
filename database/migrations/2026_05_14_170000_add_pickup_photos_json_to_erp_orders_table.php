<?php

use App\Models\Crm\ErpOrder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->json('pickup_photos_json')->nullable()->after('pickup_total_weight_lbs');
        });

        ErpOrder::withoutEvents(function () {
            ErpOrder::query()->chunkById(100, function ($orders) {
                foreach ($orders as $order) {
                    $payload = (array) ($order->crm_payload_json ?? []);
                    $detail = (array) ($payload['inventory_detail'] ?? []);
                    $legacy = $detail['pickup_photos'] ?? null;
                    if (! is_array($legacy) || $legacy === []) {
                        continue;
                    }
                    unset($detail['pickup_photos']);
                    $payload['inventory_detail'] = $detail;
                    $existing = (array) ($order->pickup_photos_json ?? []);
                    $merged = array_values(array_merge($existing, $legacy));
                    $order->forceFill([
                        'pickup_photos_json' => $merged,
                        'crm_payload_json' => $payload,
                    ])->saveQuietly();
                }
            });
        });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->dropColumn('pickup_photos_json');
        });
    }
};
