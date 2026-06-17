<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $orders = DB::table('erp_orders')->count();
        $flatRows = Schema::hasTable('erp_order_flat_payloads')
            ? DB::table('erp_order_flat_payloads')->count()
            : 0;
        $inventoryRows = Schema::hasTable('erp_order_inventory_details')
            ? DB::table('erp_order_inventory_details')->count()
            : 0;

        if ($flatRows < $orders || $inventoryRows < $orders) {
            throw new RuntimeException(
                "Refusing to drop ERP JSON columns: orders={$orders}, flat_payloads={$flatRows}, inventory_details={$inventoryRows}."
            );
        }

        Schema::dropIfExists('erp_order_json_indexes');
        Schema::dropIfExists('devices');

        Schema::table('erp_orders', function (Blueprint $table) {
            foreach ([
                'attachments_json',
                'pickup_photos_json',
                'crm_payload_json',
                'statuses',
                'current_statuses',
            ] as $column) {
                if (Schema::hasColumn('erp_orders', $column)) {
                    $table->dropColumn($column);
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            if (! Schema::hasColumn('erp_orders', 'attachments_json')) {
                $table->json('attachments_json')->nullable()->after('message');
            }
            if (! Schema::hasColumn('erp_orders', 'crm_payload_json')) {
                $table->json('crm_payload_json')->nullable()->after('attachments_json');
            }
            if (! Schema::hasColumn('erp_orders', 'pickup_photos_json')) {
                $table->json('pickup_photos_json')->nullable()->after('pickup_total_weight_lbs');
            }
            if (! Schema::hasColumn('erp_orders', 'statuses')) {
                $table->json('statuses')->nullable()->after('status');
            }
            if (! Schema::hasColumn('erp_orders', 'current_statuses')) {
                $table->json('current_statuses')->nullable()->after('statuses');
            }
        });
    }
};
