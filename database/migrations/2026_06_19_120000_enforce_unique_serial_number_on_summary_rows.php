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
            if (! $this->indexExists('erp_order_inventory_summary_rows', 'erp_order_inventory_summary_rows_serial_number_index')) {
                $table->index('serial_number', 'erp_order_inventory_summary_rows_serial_number_index');
            }
        });

        if (Schema::hasColumn('erp_order_inventory_summary_rows', 'serial_number_norm')) {
            return;
        }

        DB::statement(
            'ALTER TABLE erp_order_inventory_summary_rows '
            .'ADD COLUMN serial_number_norm VARCHAR(150) '
            ."GENERATED ALWAYS AS (NULLIF(LOWER(TRIM(serial_number)), '')) STORED"
        );

        if ($this->hasDuplicateNormalizedSerials()) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            $table->unique('serial_number_norm', 'erp_summary_rows_serial_number_norm_unique');
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if ($this->indexExists('erp_order_inventory_summary_rows', 'erp_summary_rows_serial_number_norm_unique')) {
                $table->dropUnique('erp_summary_rows_serial_number_norm_unique');
            }
        });

        if (Schema::hasColumn('erp_order_inventory_summary_rows', 'serial_number_norm')) {
            Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
                $table->dropColumn('serial_number_norm');
            });
        }
    }

    private function indexExists(string $table, string $indexName): bool
    {
        $connection = Schema::getConnection();
        $database = $connection->getDatabaseName();

        $result = DB::select(
            'SELECT 1 FROM information_schema.statistics '
            .'WHERE table_schema = ? AND table_name = ? AND index_name = ? LIMIT 1',
            [$database, $table, $indexName],
        );

        return $result !== [];
    }

    private function hasDuplicateNormalizedSerials(): bool
    {
        return DB::table('erp_order_inventory_summary_rows')
            ->selectRaw('LOWER(TRIM(serial_number)) as normalized_serial')
            ->whereRaw("TRIM(serial_number) <> ''")
            ->groupBy('normalized_serial')
            ->havingRaw('COUNT(*) > 1')
            ->limit(1)
            ->exists();
    }
};
