<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->string('pickup_inbound_source', 20)->nullable()->after('pickup_address_id');
            $table->unsignedInteger('pickup_inbound_count')->nullable()->after('pickup_inbound_source');
            $table->decimal('pickup_total_weight_lbs', 12, 2)->nullable()->after('pickup_inbound_count');
        });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->dropColumn(['pickup_inbound_source', 'pickup_inbound_count', 'pickup_total_weight_lbs']);
        });
    }
};
