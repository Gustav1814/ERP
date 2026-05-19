<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('erp_orders')
            ->whereNotNull('source_order_id')
            ->where('source_order_id', '<>', '')
            ->where(function ($query) {
                $query->whereNull('title')
                    ->orWhereColumn('title', '<>', 'source_order_id');
            })
            ->update([
                'title' => DB::raw('source_order_id'),
                'updated_at' => now(),
            ]);
    }

    public function down(): void
    {
        // Existing CRM lead titles are intentionally not restored.
    }
};
