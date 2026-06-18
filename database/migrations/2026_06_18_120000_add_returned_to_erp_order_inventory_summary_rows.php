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
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')) {
                $table->boolean('returned')->default(false)->after('pulled');
                $table->index('returned');
            }
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'returned_date')) {
                $table->date('returned_date')->nullable()->after('returned');
                $table->index('returned_date');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returned_date')) {
                $table->dropIndex(['returned_date']);
                $table->dropColumn('returned_date');
            }
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')) {
                $table->dropIndex(['returned']);
                $table->dropColumn('returned');
            }
        });
    }
};
