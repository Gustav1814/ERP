<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'erasure_method_1')) {
                $table->string('erasure_method_1', 255)->nullable()->after('data_wipe_calendar');
            }
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'erasure_result_1')) {
                $table->string('erasure_result_1', 255)->nullable()->after('erasure_method_1');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'erasure_result_1')) {
                $table->dropColumn('erasure_result_1');
            }
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'erasure_method_1')) {
                $table->dropColumn('erasure_method_1');
            }
        });
    }
};
