<?php

namespace App\Services\Crm;

use App\Models\User;
use Illuminate\Support\Carbon;

class ExecutiveReportWorkflowDetail
{
    private const ROW_CAP = 20;

    public function __construct(
        private readonly ExecutiveReportDataQueries $queries,
        private readonly DockDashboardService $dockDashboardService,
        private readonly ItadDashboardService $itadDashboardService,
        private readonly MarketplaceDashboardService $marketplaceDashboardService,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function build(User $user, Carbon $start, Carbon $end): array
    {
        $dock = $this->dockDashboardService->build();
        $itad = $this->itadDashboardService->build($user);
        $marketplace = $this->marketplaceDashboardService->build($user);

        return [
            'inbound' => [
                'period_events' => $this->queries->workflowRowsForTracks($start, $end, ['scheduled', 'serialization']),
                'pending_queue' => $this->normalizeDockRows($dock['pending_rows'] ?? []),
                'in_progress_queue' => $this->normalizeDockRows($dock['in_progress_rows'] ?? [], 'In Progress'),
                'week_pickups' => $this->flattenWeekPickups($dock['pickups_by_day'] ?? []),
            ],
            'itad' => [
                'period_events' => $this->queries->workflowRowsForTracks($start, $end, ['itad_serialization', 'data_wipe', 'physical_destruction', 'buyback']),
                'service_queues' => $this->normalizeItadQueues($itad['service_queues'] ?? []),
            ],
            'marketplace' => [
                'current_pipeline' => $this->queries->marketplaceCurrentStages(),
                'period_activity' => $this->queries->marketplacePeriodActivity($start, $end),
                'order_queues' => $this->normalizeMarketplaceOrderQueues($marketplace['order_queues'] ?? []),
                'recent_rows' => $this->queries->recentMarketplaceRows($start, $end, 30),
            ],
            'devices' => [
                'categories' => $this->queries->deviceBreakdown('device_type', 'Device Category'),
                'grades' => $this->queries->deviceBreakdown('cosmetic_condition_grade', 'Condition Grade'),
                'next_steps' => $this->queries->deviceBreakdown('next_step', 'Next Step'),
                'uninspected_by_company' => $this->queries->uninspectedByCompany(15),
            ],
            'activity' => [
                'all_workflow' => $this->queries->workflowRows($start, $end),
                'recent_events' => $this->queries->recentWorkflowEvents($start, $end, 30),
                'worker_activity' => $this->queries->workerActivity($start, $end, 20),
            ],
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @return list<array{source_order_id: string, company_name: string, stage: string, status: string, updated_at: string}>
     */
    private function normalizeDockRows(array $rows, ?string $defaultStage = null): array
    {
        return array_slice(array_map(
            fn (array $row) => $this->normalizeOrderRow($row, $defaultStage),
            $rows,
        ), 0, self::ROW_CAP);
    }

    /**
     * @param  list<array<string, mixed>>  $pickupsByDay
     * @return list<array{source_order_id: string, company_name: string, stage: string, status: string, updated_at: string}>
     */
    private function flattenWeekPickups(array $pickupsByDay): array
    {
        $rows = [];
        foreach ($pickupsByDay as $day) {
            $dateLabel = (string) ($day['date_label'] ?? $day['key'] ?? '');
            foreach ($day['orders'] ?? [] as $order) {
                $rows[] = $this->normalizeOrderRow([
                    ...$order,
                    'stage_label' => 'Week pickup',
                    'issue' => $dateLabel,
                    'pickup_date' => $order['pickup_date'] ?? $day['key'] ?? '',
                ]);
            }
        }

        return array_slice($rows, 0, self::ROW_CAP);
    }

    /**
     * @param  list<array<string, mixed>>  $serviceQueues
     * @return list<array{service: string, label: string, counts: array<string, int>, rows: array<string, list<array<string, string>>>}>
     */
    private function normalizeItadQueues(array $serviceQueues): array
    {
        return array_map(function (array $queue) {
            $normalizedRows = [];
            foreach (['pending', 'in_progress', 'completed'] as $stage) {
                $normalizedRows[$stage] = array_slice(array_map(
                    fn (array $row) => $this->normalizeOrderRow($row, $this->label($stage)),
                    $queue['rows'][$stage] ?? [],
                ), 0, self::ROW_CAP);
            }

            return [
                'service' => (string) ($queue['service'] ?? ''),
                'label' => (string) ($queue['label'] ?? ''),
                'counts' => $queue['counts'] ?? ['pending' => 0, 'in_progress' => 0, 'completed' => 0],
                'rows' => $normalizedRows,
            ];
        }, $serviceQueues);
    }

    /**
     * @param  array<string, list<array<string, mixed>>>  $orderQueues
     * @return array<string, list<array{source_order_id: string, company_name: string, stage: string, status: string, updated_at: string}>>
     */
    private function normalizeMarketplaceOrderQueues(array $orderQueues): array
    {
        $labels = [
            'ready_to_push' => 'Ready to push',
            'pending_blocked' => 'Pending / blocked',
            'already_pushed' => 'Already pushed',
        ];

        $normalized = [];
        foreach ($labels as $key => $label) {
            $normalized[$key] = array_slice(array_map(
                fn (array $row) => $this->normalizeOrderRow($row, $label),
                $orderQueues[$key] ?? [],
            ), 0, self::ROW_CAP);
        }

        return $normalized;
    }

    /**
     * @param  array<string, mixed>  $row
     * @return array{source_order_id: string, company_name: string, stage: string, status: string, updated_at: string}
     */
    private function normalizeOrderRow(array $row, ?string $defaultStage = null): array
    {
        return [
            'source_order_id' => (string) ($row['source_order_id'] ?? ''),
            'company_name' => (string) ($row['company_name'] ?? 'Unassigned'),
            'stage' => (string) ($row['stage_label'] ?? $row['stage'] ?? $defaultStage ?? ''),
            'status' => (string) ($row['status'] ?? $row['issue'] ?? ''),
            'updated_at' => $this->queries->dateOnly($row['updated_at'] ?? $row['activity_at'] ?? $row['pickup_date'] ?? ''),
        ];
    }

    private function label(string $value): string
    {
        return str($value)->replace('_', ' ')->title()->toString();
    }
}
