<?php

use App\Services\Crm\OrderRelationalSyncService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('erp_orders', 'crm_payload_json')) {
            return;
        }

        OrderRelationalSyncService::backfillAll();
    }

    public function down(): void
    {
        // Backfill only. Relational table drops live in the table-create migration rollback.
    }
};
