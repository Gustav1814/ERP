<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_order_payload_attributes')) {
            return;
        }

        if (Schema::hasTable('erp_order_flat_payloads')) {
            DB::statement("
                UPDATE erp_order_flat_payloads flat
                JOIN erp_order_payload_attributes locked_at
                    ON locked_at.erp_order_id = flat.erp_order_id
                    AND locked_at.path = 'manual.services_selection_lock.locked_at'
                    AND locked_at.value_text IS NOT NULL
                    AND locked_at.value_text <> ''
                LEFT JOIN erp_order_payload_attributes locked_by_id
                    ON locked_by_id.erp_order_id = flat.erp_order_id
                    AND locked_by_id.path = 'manual.services_selection_lock.locked_by.id'
                LEFT JOIN erp_order_payload_attributes locked_by_name
                    ON locked_by_name.erp_order_id = flat.erp_order_id
                    AND locked_by_name.path = 'manual.services_selection_lock.locked_by.name'
                LEFT JOIN erp_order_payload_attributes locked_by_email
                    ON locked_by_email.erp_order_id = flat.erp_order_id
                    AND locked_by_email.path = 'manual.services_selection_lock.locked_by.email'
                SET
                    flat.manual_services_selection_locked = 1,
                    flat.manual_services_selection_locked_at = COALESCE(flat.manual_services_selection_locked_at, locked_at.value_text),
                    flat.manual_services_selection_locked_by_id = COALESCE(flat.manual_services_selection_locked_by_id, locked_by_id.value_number),
                    flat.manual_services_selection_locked_by_name = COALESCE(flat.manual_services_selection_locked_by_name, locked_by_name.value_text),
                    flat.manual_services_selection_locked_by_email = COALESCE(flat.manual_services_selection_locked_by_email, locked_by_email.value_text),
                    flat.updated_at = NOW()
            ");
        }

        if (Schema::hasTable('erp_order_manual_details')) {
            DB::statement("
                UPDATE erp_order_manual_details md
                JOIN erp_order_payload_attributes locked_at
                    ON locked_at.erp_order_id = md.erp_order_id
                    AND locked_at.path = 'manual.services_selection_lock.locked_at'
                    AND locked_at.value_text IS NOT NULL
                    AND locked_at.value_text <> ''
                LEFT JOIN erp_order_payload_attributes locked_by_id
                    ON locked_by_id.erp_order_id = md.erp_order_id
                    AND locked_by_id.path = 'manual.services_selection_lock.locked_by.id'
                LEFT JOIN erp_order_payload_attributes locked_by_name
                    ON locked_by_name.erp_order_id = md.erp_order_id
                    AND locked_by_name.path = 'manual.services_selection_lock.locked_by.name'
                LEFT JOIN erp_order_payload_attributes locked_by_email
                    ON locked_by_email.erp_order_id = md.erp_order_id
                    AND locked_by_email.path = 'manual.services_selection_lock.locked_by.email'
                SET
                    md.services_selection_locked = 1,
                    md.services_selection_locked_at = COALESCE(md.services_selection_locked_at, locked_at.value_text),
                    md.services_selection_locked_by_id = COALESCE(md.services_selection_locked_by_id, locked_by_id.value_number),
                    md.services_selection_locked_by_name = COALESCE(md.services_selection_locked_by_name, locked_by_name.value_text),
                    md.services_selection_locked_by_email = COALESCE(md.services_selection_locked_by_email, locked_by_email.value_text),
                    md.updated_at = NOW()
            ");
        }
    }

    public function down(): void
    {
        // Data backfill only. Do not erase recovered audit fields on rollback.
    }
};
