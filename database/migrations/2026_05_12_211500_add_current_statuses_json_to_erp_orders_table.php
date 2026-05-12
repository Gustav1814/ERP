<?php

use App\Services\Crm\ErpOrderStatusService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->json('current_statuses')->nullable()->after('statuses');
        });

        $statusService = app(ErpOrderStatusService::class);

        DB::table('erp_orders')
            ->select(['id', 'status', 'statuses'])
            ->orderBy('id')
            ->chunkById(200, function ($orders) use ($statusService) {
                foreach ($orders as $order) {
                    $flatStatuses = json_decode((string) ($order->statuses ?? ''), true);
                    if (! is_array($flatStatuses) || $flatStatuses === []) {
                        $status = trim((string) ($order->status ?? ''));
                        $flatStatuses = $status !== '' ? [$status] : [];
                    }

                    $currentStatuses = $statusService->currentStatusesFromFlat($flatStatuses);

                    DB::table('erp_orders')
                        ->where('id', $order->id)
                        ->update(['current_statuses' => json_encode($currentStatuses)]);
                }
            });
    }

    public function down(): void
    {
        Schema::table('erp_orders', function (Blueprint $table) {
            $table->dropColumn('current_statuses');
        });
    }
};
