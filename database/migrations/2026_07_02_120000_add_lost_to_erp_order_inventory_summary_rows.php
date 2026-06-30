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
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'lost')) {
                $table->boolean('lost')->default(false)->after('pulled');
                $table->index('lost');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'lost')) {
                $table->dropIndex(['lost']);
                $table->dropColumn('lost');
            }
        });
    }
};
