<?php

use App\Enums\ErpOrderStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('erp_orders')
            ->whereIn('status', ['new', 'in_progress', 'cancelled'])
            ->update(['status' => ErpOrderStatus::Scheduled->value]);

        DB::table('erp_orders')
            ->where('status', 'completed')
            ->update(['status' => ErpOrderStatus::BuybackCompleted->value]);

        $enumValues = ErpOrderStatus::values();
        $enumSql = "'".implode("','", $enumValues)."'";

        if (Schema::getConnection()->getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE erp_orders MODIFY status ENUM({$enumSql}) NOT NULL DEFAULT '".ErpOrderStatus::Scheduled->value."'");
            return;
        }

        Schema::table('erp_orders', function (Blueprint $table) {
            $table->string('status', 50)->default(ErpOrderStatus::Scheduled->value)->change();
        });
    }

    public function down(): void
    {
        if (Schema::getConnection()->getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE erp_orders MODIFY status VARCHAR(50) NOT NULL DEFAULT 'new'");
            return;
        }

        Schema::table('erp_orders', function (Blueprint $table) {
            $table->string('status', 50)->default('new')->change();
        });
    }
};
