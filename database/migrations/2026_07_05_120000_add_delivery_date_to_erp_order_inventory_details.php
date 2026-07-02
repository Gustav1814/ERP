<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_order_inventory_details')) {
            return;
        }

        Schema::table('erp_order_inventory_details', function (Blueprint $table) {
            if (! Schema::hasColumn('erp_order_inventory_details', 'delivery_date')) {
                $table->date('delivery_date')->nullable()->after('delivered_date');
                $table->index('delivery_date');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_details')) {
            return;
        }

        Schema::table('erp_order_inventory_details', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_details', 'delivery_date')) {
                $table->dropIndex(['delivery_date']);
                $table->dropColumn('delivery_date');
            }
        });
    }
};
