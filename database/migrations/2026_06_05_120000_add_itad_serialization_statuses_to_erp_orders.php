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
        $enumValues = ErpOrderStatus::values();
        $enumSql = "'".implode("','", $enumValues)."'";

        if (Schema::getConnection()->getDriverName() === 'mysql') {
            DB::statement("ALTER TABLE erp_orders MODIFY status ENUM({$enumSql}) NOT NULL DEFAULT '".ErpOrderStatus::Scheduled->value."'");

            return;
        }

        Schema::table('erp_orders', function (Blueprint $table) {
            $table->string('status', 64)->default(ErpOrderStatus::Scheduled->value)->change();
        });
    }

    public function down(): void
    {
        foreach (
            [
                ErpOrderStatus::ItadSerializationScheduled,
                ErpOrderStatus::ItadSerializationPending,
                ErpOrderStatus::ItadSerializationInProgress,
                ErpOrderStatus::ItadSerializationCompleted,
            ] as $status
        ) {
            DB::table('erp_orders')
                ->where('status', $status->value)
                ->update(['status' => ErpOrderStatus::Scheduled->value]);
        }

        $withoutItadSerialization = array_values(array_filter(
            ErpOrderStatus::values(),
            static fn (string $v) => ! str_starts_with($v, 'itad_serialization_'),
        ));

        if (Schema::getConnection()->getDriverName() === 'mysql') {
            $enumSql = "'".implode("','", $withoutItadSerialization)."'";
            DB::statement("ALTER TABLE erp_orders MODIFY status ENUM({$enumSql}) NOT NULL DEFAULT '".ErpOrderStatus::Scheduled->value."'");
        }
    }
};
