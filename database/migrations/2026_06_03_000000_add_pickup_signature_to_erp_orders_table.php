<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->longText('pickup_signature')->nullable()->after('pickup_notes');
        });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->dropColumn('pickup_signature');
        });
    }
};
