<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'serial_number_norm')) {
            return;
        }

        DB::statement(
            'ALTER TABLE erp_order_inventory_summary_rows '
            .'MODIFY COLUMN serial_number_norm VARCHAR(150) '
            .'GENERATED ALWAYS AS ('
            ."CASE WHEN LOWER(TRIM(serial_number)) IN ('n/a', 'missing') THEN NULL "
            ."ELSE NULLIF(LOWER(TRIM(serial_number)), '') END"
            .') STORED'
        );
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'serial_number_norm')) {
            return;
        }

        DB::statement(
            'ALTER TABLE erp_order_inventory_summary_rows '
            .'MODIFY COLUMN serial_number_norm VARCHAR(150) '
            .'GENERATED ALWAYS AS ('
            ."CASE WHEN LOWER(TRIM(serial_number)) = 'n/a' THEN NULL "
            ."ELSE NULLIF(LOWER(TRIM(serial_number)), '') END"
            .') STORED'
        );
    }
};
