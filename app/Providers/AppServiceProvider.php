<?php

namespace App\Providers;

use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderRelationalSyncService;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        ErpOrder::saved(function (ErpOrder $order): void {
            try {
                OrderRelationalSyncService::syncFromOrder($order);
            } catch (\Throwable $e) {
                report($e);
            }
        });

        ErpOrder::deleted(function (ErpOrder $order): void {
            try {
                OrderRelationalSyncService::deleteForOrder($order);
            } catch (\Throwable $e) {
                report($e);
            }
        });
    }
}
