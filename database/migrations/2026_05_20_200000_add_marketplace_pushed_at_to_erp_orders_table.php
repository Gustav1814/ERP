<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->timestamp('marketplace_pushed_at')->nullable()->after('picked_up_at');
            $table->index('marketplace_pushed_at');
        });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->dropIndex(['marketplace_pushed_at']);
            $table->dropColumn('marketplace_pushed_at');
        });
    }
};
