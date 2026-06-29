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
            if ($this->indexExists('erp_order_inventory_summary_rows', 'erp_summary_rows_serial_number_norm_unique')) {
                $table->dropUnique('erp_summary_rows_serial_number_norm_unique');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'serial_number_norm')) {
            return;
        }

        if ($this->hasDuplicateNormalizedSerials()) {
            return;
        }

        Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
            if (! $this->indexExists('erp_order_inventory_summary_rows', 'erp_summary_rows_serial_number_norm_unique')) {
                $table->unique('serial_number_norm', 'erp_summary_rows_serial_number_norm_unique');
            }
        });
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
            ->whereRaw("LOWER(TRIM(serial_number)) NOT IN ('n/a', 'missing')")
            ->groupBy('normalized_serial')
            ->havingRaw('COUNT(*) > 1')
            ->limit(1)
            ->exists();
    }
};
