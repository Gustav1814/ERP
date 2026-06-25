<?php

use App\Services\Crm\ErpOrderStatusService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * ITAD Serialization and the serialization table apply to every order.
 * Reconcile existing orders via erp_order_status_tracks (relational status storage).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('erp_orders') || ! Schema::hasTable('erp_order_status_tracks')) {
            return;
        }

        $statusService = app(ErpOrderStatusService::class);

        DB::table('erp_orders')
            ->orderBy('id')
            ->chunkById(200, function ($orders) use ($statusService): void {
                foreach ($orders as $order) {
                    $orderId = (int) $order->id;

                    $current = $statusService->normalizeCurrentStatuses(
                        $this->currentStatusesForOrder($orderId),
                    );

                    $services = $this->manualServicesForOrder($orderId, 'service');
                    $serializationServices = $this->manualServicesForOrder($orderId, 'serialization_service');

                    $reconciled = $statusService->reconcileCurrentStatuses(
                        $current,
                        $services,
                        $serializationServices,
                    );

                    if (json_encode($reconciled) === json_encode($current)) {
                        continue;
                    }

                    $this->syncStatusTracks($orderId, $current, $reconciled);

                    DB::table('erp_orders')->where('id', $orderId)->update([
                        'status' => $statusService->displayStatus($reconciled),
                        'updated_at' => now(),
                    ]);
                }
            });
    }

    public function down(): void
    {
        // Non-reversible data normalization.
    }

    /**
     * @return array<string, string>
     */
    private function currentStatusesForOrder(int $orderId): array
    {
        return DB::table('erp_order_status_tracks')
            ->where('erp_order_id', $orderId)
            ->pluck('status', 'track')
            ->map(fn ($status) => trim((string) $status))
            ->filter(fn (string $status) => $status !== '')
            ->all();
    }

    /**
     * @return list<string>
     */
    private function manualServicesForOrder(int $orderId, string $serviceType): array
    {
        if (Schema::hasTable('erp_order_manual_services')) {
            $fromManual = DB::table('erp_order_manual_services')
                ->where('erp_order_id', $orderId)
                ->where('service_type', $serviceType)
                ->orderBy('position')
                ->pluck('service_name')
                ->map(fn ($name) => trim((string) $name))
                ->filter()
                ->values()
                ->all();

            if ($fromManual !== []) {
                return $fromManual;
            }
        }

        if (! Schema::hasTable('erp_order_flat_payloads')) {
            return [];
        }

        $column = $serviceType === 'serialization_service'
            ? 'manual_serialization_services_text'
            : 'manual_services_text';

        return $this->linesFromText(
            DB::table('erp_order_flat_payloads')
                ->where('erp_order_id', $orderId)
                ->value($column),
        );
    }

    /**
     * @param  array<string, string>  $before
     * @param  array<string, string>  $after
     */
    private function syncStatusTracks(int $orderId, array $before, array $after): void
    {
        $now = now();

        foreach ($after as $track => $status) {
            $status = trim((string) $status);
            if ($status === '') {
                continue;
            }

            $existing = DB::table('erp_order_status_tracks')
                ->where('erp_order_id', $orderId)
                ->where('track', $track)
                ->first();

            if ($existing) {
                if ((string) ($existing->status ?? '') === $status) {
                    continue;
                }

                DB::table('erp_order_status_tracks')
                    ->where('id', $existing->id)
                    ->update([
                        'status' => $status,
                        'updated_at' => $now,
                    ]);

                continue;
            }

            DB::table('erp_order_status_tracks')->insert([
                'erp_order_id' => $orderId,
                'track' => $track,
                'status' => $status,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        foreach (array_keys($before) as $track) {
            if (array_key_exists($track, $after)) {
                continue;
            }

            DB::table('erp_order_status_tracks')
                ->where('erp_order_id', $orderId)
                ->where('track', $track)
                ->delete();
        }
    }

    /**
     * @return list<string>
     */
    private function linesFromText(mixed $text): array
    {
        $text = trim((string) $text);
        if ($text === '') {
            return [];
        }

        return collect(preg_split('/\r\n|\r|\n/', $text) ?: [])
            ->map(fn ($line) => trim((string) $line))
            ->filter()
            ->values()
            ->all();
    }
};
