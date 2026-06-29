<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'return_count')) {
                $table->unsignedInteger('return_count')->default(0)->after('returned_date');
                $table->index('return_count');
            }
        });

        if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')) {
            DB::table('erp_order_inventory_summary_rows')
                ->where('returned', 1)
                ->where('return_count', 0)
                ->update(['return_count' => 1]);
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'return_count')) {
                $table->dropIndex(['return_count']);
                $table->dropColumn('return_count');
            }
        });
    }
};
