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
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_next_step')) {
                $table->string('returns_next_step', 255)->nullable()->after('next_step');
            }
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_notes')) {
                $table->text('returns_notes')->nullable()->after('returns_next_step');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_notes')) {
                $table->dropColumn('returns_notes');
            }
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_next_step')) {
                $table->dropColumn('returns_next_step');
            }
        });
    }
};
