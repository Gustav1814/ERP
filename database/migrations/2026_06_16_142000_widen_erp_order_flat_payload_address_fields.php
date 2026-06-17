<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_order_flat_payloads')) {
            return;
        }

        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_line1 TEXT NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_line2 TEXT NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_zip VARCHAR(255) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_country VARCHAR(120) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_line1 TEXT NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_line2 TEXT NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_zip VARCHAR(255) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_country VARCHAR(120) NULL');
    }

    public function down(): void
    {
        if (! Schema::hasTable('erp_order_flat_payloads')) {
            return;
        }

        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_line1 VARCHAR(255) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_line2 VARCHAR(255) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_zip VARCHAR(40) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY pickup_address_country VARCHAR(10) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_line1 VARCHAR(255) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_line2 VARCHAR(255) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_zip VARCHAR(40) NULL');
        DB::statement('ALTER TABLE erp_order_flat_payloads MODIFY billing_address_country VARCHAR(10) NULL');
    }
};
