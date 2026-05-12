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
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->json('statuses')->nullable()->after('status');
        });

        DB::table('erp_orders')
            ->select(['id', 'status'])
            ->orderBy('id')
            ->chunkById(200, function ($orders) {
                foreach ($orders as $order) {
                    $status = trim((string) ($order->status ?? ''));
                    $statuses = $status !== ''
                        ? [$status]
                        : [ErpOrderStatus::Scheduled->value];

                    DB::table('erp_orders')
                        ->where('id', $order->id)
                        ->update(['statuses' => json_encode($statuses)]);
                }
            });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->dropColumn('statuses');
        });
    }
};
