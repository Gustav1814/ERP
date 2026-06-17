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
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'pulled')) {
                $table->boolean('pulled')->default(false)->after('marketplace_listed_at');
                $table->index('pulled');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'pulled')) {
                $table->dropIndex(['pulled']);
                $table->dropColumn('pulled');
            }
        });
    }
};
