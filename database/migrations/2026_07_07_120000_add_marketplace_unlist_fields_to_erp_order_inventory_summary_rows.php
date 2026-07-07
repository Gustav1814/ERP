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
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlist_reason')) {
                $table->text('marketplace_unlist_reason')->nullable()->after('marketplace_listed_at');
            }
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlisted_at')) {
                $table->timestamp('marketplace_unlisted_at')->nullable()->after('marketplace_unlist_reason');
                $table->index('marketplace_unlisted_at');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlisted_at')) {
                $table->dropIndex(['marketplace_unlisted_at']);
                $table->dropColumn('marketplace_unlisted_at');
            }
            if (Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlist_reason')) {
                $table->dropColumn('marketplace_unlist_reason');
            }
        });
    }
};
