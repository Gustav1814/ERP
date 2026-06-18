<?php

namespace App\Services\CompanyPortal;

use App\Models\Crm\Company;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderRelationalPayloadService;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class CompanyPortalDashboardService
{
    public function build(CompanyUser $portalUser): array
    {
        $company = Company::query()
            ->with([
                'addresses',
                'users',
                'orders' => fn ($query) => $query->latest('updated_at'),
            ])
            ->findOrFail($portalUser->company_id);

        OrderRelationalPayloadService::hydrateOrders($company->orders);

        $orders = $company->orders;
        $metrics = $this->metrics($orders);
        $inventory = $this->inventoryInsights($orders);
        $documents = $this->documentReadiness($orders);
        $timeline = $this->timeline($orders);

        return [
            'generated_at' => now()->toIso8601String(),
            'overall_status' => $this->overallStatus($metrics),
            'company' => CompanyPortalPresenter::company($company),
            'user' => [
                'id' => (int) $portalUser->id,
                'name' => (string) $portalUser->name,
                'email' => strtolower((string) ($portalUser->email ?? '')),
            ],
            'metrics' => $metrics,
            'upcoming_pickups' => $this->upcomingPickups($orders),
            'recent_orders' => $orders
                ->take(8)
                ->map(fn (ErpOrder $order) => CompanyPortalPresenter::orderSummary($order))
                ->values()
                ->all(),
            'recent_activity' => $timeline,
            'inventory' => $inventory,
            'documents' => $documents,
            'device_breakdown' => $inventory['by_device_type'],
        ];
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function metrics(Collection $orders): array
    {
        $active = 0;
        $completed = 0;
        $scheduledPickups = 0;
        $inProgress = 0;
        $needsAttention = 0;

        foreach ($orders as $order) {
            $statuses = CompanyPortalPresenter::orderStatuses($order);
            if ($this->isCompleted($statuses)) {
                $completed++;
            } else {
                $active++;
            }
            if ($this->isInProgress($statuses)) {
                $inProgress++;
            }
            if ($order->pickup_date && ! $order->picked_up_at) {
                $scheduledPickups++;
            }
            if (CompanyPortalPresenter::orderNeedsAttention($order, $statuses)) {
                $needsAttention++;
            }
        }

        return [
            'total_orders' => $orders->count(),
            'active_orders' => $active,
            'completed_orders' => $completed,
            'scheduled_pickups' => $scheduledPickups,
            'in_progress' => $inProgress,
            'needs_attention' => $needsAttention,
            'total_devices' => $this->totalDevices($orders),
            'documents_ready' => $this->totalDocumentCount($orders),
        ];
    }

    /** @param  array<int, string>  $statuses */
    private function isCompleted(array $statuses): bool
    {
        if ($statuses === []) {
            return false;
        }

        return collect($statuses)->every(fn ($status) => str_contains($status, 'completed'));
    }

    /** @param  array<int, string>  $statuses */
    private function isInProgress(array $statuses): bool
    {
        return collect($statuses)->contains(
            fn ($status) => str_contains($status, 'in_progress') || str_contains($status, 'pending'),
        );
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function upcomingPickups(Collection $orders): array
    {
        $today = Carbon::today();

        return $orders
            ->filter(fn (ErpOrder $order) => $order->pickup_date && ! $order->picked_up_at)
            ->sortBy('pickup_date')
            ->take(6)
            ->map(fn (ErpOrder $order) => [
                'order_id' => (int) $order->id,
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'title' => (string) ($order->title ?? ''),
                'pickup_date' => optional($order->pickup_date)->format('Y-m-d'),
                'is_overdue' => $order->pickup_date ? $order->pickup_date->lt($today) : false,
                'status' => (string) ($order->status?->value ?? $order->status ?? ''),
            ])
            ->values()
            ->all();
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function timeline(Collection $orders): array
    {
        return $orders
            ->sortByDesc('updated_at')
            ->take(10)
            ->map(function (ErpOrder $order) {
                $statuses = CompanyPortalPresenter::orderStatuses($order);

                return [
                    'order_id' => (int) $order->id,
                    'source_order_id' => (string) ($order->source_order_id ?? ''),
                    'title' => (string) ($order->title ?? ''),
                    'status' => $statuses[0] ?? (string) ($order->status?->value ?? ''),
                    'statuses' => $statuses,
                    'updated_at' => optional($order->updated_at)?->toIso8601String(),
                    'pickup_date' => optional($order->pickup_date)->format('Y-m-d'),
                ];
            })
            ->values()
            ->all();
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function inventoryInsights(Collection $orders): array
    {
        $byDeviceType = [];
        $serialized = 0;
        $pendingSerialization = 0;
        $dataWipeCompleted = 0;
        $totalWeight = 0.0;

        foreach ($orders as $order) {
            $payload = (array) ($order->crm_payload_json ?? []);
            $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
            $summaryTable = (array) ($inventoryDetail['summary_table'] ?? []);

            foreach ($summaryTable as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $deviceType = trim((string) ($row['device_type'] ?? 'Unknown')) ?: 'Unknown';
                $byDeviceType[$deviceType] = ($byDeviceType[$deviceType] ?? 0) + 1;
                if (! empty($row['serial_number'])) {
                    $serialized++;
                } else {
                    $pendingSerialization++;
                }
            }

            $statuses = CompanyPortalPresenter::orderStatuses($order);
            if (collect($statuses)->contains(fn ($s) => str_contains($s, 'data_wipe_completed'))) {
                $dataWipeCompleted++;
            }

            if ($order->pickup_total_weight_lbs) {
                $totalWeight += (float) $order->pickup_total_weight_lbs;
            }
        }

        arsort($byDeviceType);

        return [
            'serialized_rows' => $serialized,
            'pending_serialization_rows' => $pendingSerialization,
            'data_wipe_completed_orders' => $dataWipeCompleted,
            'total_weight_lbs' => round($totalWeight, 2),
            'by_device_type' => collect($byDeviceType)
                ->map(fn ($count, $type) => ['device_type' => $type, 'count' => $count])
                ->values()
                ->take(8)
                ->all(),
        ];
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function documentReadiness(Collection $orders): array
    {
        $ready = [];
        foreach ($orders as $order) {
            $count = CompanyPortalPresenter::documentCount($order);
            if ($count <= 0) {
                continue;
            }
            $ready[] = [
                'order_id' => (int) $order->id,
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'title' => (string) ($order->title ?? ''),
                'document_count' => $count,
                'updated_at' => optional($order->updated_at)?->toIso8601String(),
            ];
        }

        return [
            'ready_count' => count($ready),
            'orders' => array_slice($ready, 0, 8),
        ];
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function totalDevices(Collection $orders): int
    {
        $total = 0;
        foreach ($orders as $order) {
            $payload = (array) ($order->crm_payload_json ?? []);
            $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
            $summaryTable = (array) ($inventoryDetail['summary_table'] ?? []);
            $total += count($summaryTable);
            if ($total === 0 && $order->quantity) {
                $total += (int) $order->quantity;
            }
        }

        return $total;
    }

    /** @param  Collection<int, ErpOrder>  $orders */
    private function totalDocumentCount(Collection $orders): int
    {
        return $orders->sum(fn (ErpOrder $order) => CompanyPortalPresenter::documentCount($order));
    }

  /** @param  array<string, int>  $metrics */
    private function overallStatus(array $metrics): array
    {
        if (($metrics['needs_attention'] ?? 0) > 0) {
            return ['key' => 'attention', 'label' => 'Needs attention', 'tone' => 'amber'];
        }
        if (($metrics['in_progress'] ?? 0) > 0) {
            return ['key' => 'in_progress', 'label' => 'Processing in progress', 'tone' => 'accent'];
        }
        if (($metrics['total_orders'] ?? 0) === 0) {
            return ['key' => 'empty', 'label' => 'No orders yet', 'tone' => 'neutral'];
        }

        return ['key' => 'healthy', 'label' => 'On track', 'tone' => 'emerald'];
    }
}
