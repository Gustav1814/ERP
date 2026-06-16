<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('inventory_types')
            ->whereNull('deleted_at')
            ->where('name', 'WAP (Wireless Access Point)')
            ->update([
                'data_classification' => 'data_bearing',
                'updated_at' => now(),
            ]);

        foreach (['data_bearing', 'non_data_bearing'] as $classification) {
            $sort = 1;
            $rows = DB::table('inventory_types')
                ->whereNull('deleted_at')
                ->where('data_classification', $classification)
                ->orderBy('name')
                ->get(['id']);

            foreach ($rows as $row) {
                DB::table('inventory_types')
                    ->where('id', $row->id)
                    ->update([
                        'sort_order' => $sort++,
                        'updated_at' => now(),
                    ]);
            }
        }
    }

    public function down(): void
    {
        DB::table('inventory_types')
            ->whereNull('deleted_at')
            ->where('name', 'WAP (Wireless Access Point)')
            ->update([
                'data_classification' => 'non_data_bearing',
                'updated_at' => now(),
            ]);
    }
};
