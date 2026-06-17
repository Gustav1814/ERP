<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('inventory_types')) {
            return;
        }

        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            DB::statement("
                UPDATE erp_order_inventory_summary_rows r
                JOIN inventory_types t
                    ON LOWER(TRIM(t.name)) = LOWER(TRIM(r.inventory_type))
                SET
                    r.data_classification = t.data_classification,
                    r.updated_at = NOW()
                WHERE r.inventory_type IS NOT NULL
                    AND TRIM(r.inventory_type) <> ''
            ");

            DB::statement("
                UPDATE erp_order_inventory_summary_rows r
                JOIN inventory_types t
                    ON LOWER(TRIM(t.name)) = LOWER(TRIM(r.device_type))
                SET
                    r.data_classification = t.data_classification,
                    r.updated_at = NOW()
                WHERE (r.inventory_type IS NULL OR TRIM(r.inventory_type) = '')
                    AND r.device_type IS NOT NULL
                    AND TRIM(r.device_type) <> ''
            ");
        }

        if (Schema::hasTable('erp_order_simple_summary_rows')) {
            DB::statement("
                UPDATE erp_order_simple_summary_rows r
                JOIN inventory_types t
                    ON LOWER(TRIM(t.name)) = LOWER(TRIM(r.device_type))
                SET
                    r.data_classification = t.data_classification,
                    r.updated_at = NOW()
                WHERE r.device_type IS NOT NULL
                    AND TRIM(r.device_type) <> ''
            ");
        }

        if (Schema::hasTable('erp_order_rough_summary_lines')) {
            DB::statement("
                UPDATE erp_order_rough_summary_lines r
                JOIN inventory_types t
                    ON LOWER(TRIM(t.name)) = LOWER(TRIM(r.device_type))
                SET
                    r.data_classification = t.data_classification,
                    r.updated_at = NOW()
                WHERE r.device_type IS NOT NULL
                    AND TRIM(r.device_type) <> ''
            ");
        }
    }

    public function down(): void
    {
        // Classification repair only. Do not undo corrected row classifications.
    }
};
