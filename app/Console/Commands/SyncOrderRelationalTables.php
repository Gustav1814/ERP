<?php

namespace App\Console\Commands;

use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderRelationalSyncService;
use Illuminate\Console\Command;

class SyncOrderRelationalTables extends Command
{
    protected $signature = 'erp:sync-order-relational {--order-id=* : Sync only specific ERP order IDs} {--counts : Print normalized row counts after sync}';

    protected $description = 'Backfill normalized ERP order tables from the current JSON-backed order data.';

    public function handle(): int
    {
        $orderIds = array_values(array_filter(array_map('intval', (array) $this->option('order-id'))));
        $query = ErpOrder::withTrashed()
            ->when($orderIds !== [], fn ($q) => $q->whereIn('id', $orderIds));

        $total = (clone $query)->count();
        $bar = $this->output->createProgressBar($total);
        $bar->start();

        $synced = 0;
        $query->orderBy('id')->chunkById(100, function ($orders) use (&$synced, $bar): void {
            foreach ($orders as $order) {
                OrderRelationalSyncService::syncFromOrder($order);
                $synced++;
                $bar->advance();
            }
        });

        $bar->finish();
        $this->newLine();
        $this->info("Synced {$synced} ERP orders into normalized relational tables.");

        if ($this->option('counts')) {
            foreach (OrderRelationalSyncService::counts() as $table => $count) {
                $this->line(str_pad($table, 52).$count);
            }
        }

        return self::SUCCESS;
    }
}
