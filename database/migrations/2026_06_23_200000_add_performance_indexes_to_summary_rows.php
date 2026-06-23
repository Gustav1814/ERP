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
            // Index for marketplace pending queries
            $table->index(
                ['erp_order_id', 'source_kind', 'marketplace_pushed_at', 'marketplace_processed_at'],
                'idx_summary_rows_marketplace_pending'
            );
            // Index for marketplace processed/listed/sold queries
            $table->index(
                ['source_kind', 'marketplace_processed_at', 'pk_status'],
                'idx_summary_rows_marketplace_processed'
            );
        });

        if (Schema::hasTable('erp_order_flat_payloads')) {
            Schema::table('erp_order_flat_payloads', function (Blueprint $table) {
                if (! $this->hasIndex('erp_order_flat_payloads', 'erp_order_id')) {
                    $table->index('erp_order_id', 'idx_flat_payloads_order_id');
                }
            });
        }

        if (Schema::hasTable('erp_order_status_tracks')) {
            Schema::table('erp_order_status_tracks', function (Blueprint $table) {
                if (! $this->hasIndex('erp_order_status_tracks', 'erp_order_id')) {
                    $table->index('erp_order_id', 'idx_status_tracks_order_id');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            Schema::table('erp_order_inventory_summary_rows', function (Blueprint $table) {
                $table->dropIndex('idx_summary_rows_marketplace_pending');
                $table->dropIndex('idx_summary_rows_marketplace_processed');
            });
        }

        if (Schema::hasTable('erp_order_flat_payloads') && $this->hasIndex('erp_order_flat_payloads', 'erp_order_id')) {
            Schema::table('erp_order_flat_payloads', function (Blueprint $table) {
                $table->dropIndex('idx_flat_payloads_order_id');
            });
        }

        if (Schema::hasTable('erp_order_status_tracks') && $this->hasIndex('erp_order_status_tracks', 'erp_order_id')) {
            Schema::table('erp_order_status_tracks', function (Blueprint $table) {
                $table->dropIndex('idx_status_tracks_order_id');
            });
        }
    }

    private function hasIndex(string $table, string $column): bool
    {
        $indexes = Schema::getIndexes($table);
        foreach ($indexes as $index) {
            if (in_array($column, $index['columns'], true)) {
                return true;
            }
        }

        return false;
    }
};
