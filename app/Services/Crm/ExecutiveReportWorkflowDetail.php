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
                ...$this->buildDeviceSection(),
            ],
            'activity' => [
                'all_workflow' => $this->queries->workflowRows($start, $end),
                'recent_events' => $this->queries->recentWorkflowEvents($start, $end, 30),
                'worker_activity' => $this->queries->workerActivity($start, $end, 20),
            ],
        ];
    }

    /**
     * @return array{
     *   categories: list<array{label: string, rows: int}>,
     *   grades: list<array{label: string, rows: int}>,
     *   next_steps: list<array{label: string, rows: int}>,
     *   uninspected_by_company: list<array{company: string, units: int}>,
     *   insights: list<string>
     * }
     */
    private function buildDeviceSection(): array
    {
        $categories = $this->queries->deviceBreakdown('device_type', 'Device Category');
        $grades = $this->queries->deviceBreakdown('cosmetic_condition_grade', 'Condition Grade');
        $nextSteps = $this->queries->deviceBreakdown('next_step', 'Next Step');
        $uninspectedByCompany = $this->queries->uninspectedByCompany(15);

        return [
            'categories' => $categories,
            'grades' => $grades,
            'next_steps' => $nextSteps,
            'uninspected_by_company' => $uninspectedByCompany,
            'insights' => $this->buildDeviceInsights($categories, $grades, $nextSteps, $uninspectedByCompany),
        ];
    }

    /**
     * @param  list<array{label: string, rows: int}>  $categories
     * @param  list<array{label: string, rows: int}>  $grades
     * @param  list<array{label: string, rows: int}>  $nextSteps
     * @param  list<array{company: string, units: int}>  $uninspectedByCompany
     * @return list<string>
     */
    private function buildDeviceInsights(
        array $categories,
        array $grades,
        array $nextSteps,
        array $uninspectedByCompany,
    ): array {
        $insights = [];

        $categoryTotal = array_sum(array_column($categories, 'rows'));
        $topCategory = $categories[0] ?? null;
        if ($topCategory && $categoryTotal > 0) {
            $share = (int) round(($topCategory['rows'] / $categoryTotal) * 100);
            $insights[] = "{$topCategory['label']} is the largest device category at ".number_format($topCategory['rows'])." rows ({$share}% of tracked devices).";
        }

        $gradedRows = array_values(array_filter(
            $grades,
            fn (array $row) => ! str_contains(strtolower((string) ($row['label'] ?? '')), 'unassigned')
        ));
        $gradeTotal = array_sum(array_column($gradedRows, 'rows'));
        $topGrade = $gradedRows[0] ?? null;
        if ($topGrade && $gradeTotal > 0) {
            $share = (int) round(($topGrade['rows'] / $gradeTotal) * 100);
            if ($share >= 60) {
                $insights[] = "{$topGrade['label']} dominates the graded mix at ".number_format($topGrade['rows'])." rows ({$share}% of graded devices).";
            } elseif (count($gradedRows) > 1) {
                $secondGrade = $gradedRows[1];
                $insights[] = "Condition mix is led by {$topGrade['label']} (".number_format($topGrade['rows']).") followed by {$secondGrade['label']} (".number_format($secondGrade['rows']).').';
            }
        }

        $unassignedNextStep = collect($nextSteps)->first(function (array $row) {
            return str_contains(strtolower((string) ($row['label'] ?? '')), 'unassigned');
        });
        if (is_array($unassignedNextStep) && (int) ($unassignedNextStep['rows'] ?? 0) > 0) {
            $insights[] = number_format((int) $unassignedNextStep['rows']).' device rows are still missing a next-step assignment.';
        } elseif (($nextSteps[0]['label'] ?? null) && ($nextSteps[0]['rows'] ?? 0) > 0) {
            $insights[] = "The most common device disposition is {$nextSteps[0]['label']} with ".number_format((int) $nextSteps[0]['rows']).' rows.';
        }

        if ($uninspectedByCompany !== []) {
            $topCompany = $uninspectedByCompany[0];
            $companyTotal = array_sum(array_column($uninspectedByCompany, 'units'));
            $share = $companyTotal > 0 ? (int) round(($topCompany['units'] / $companyTotal) * 100) : 0;
            $insights[] = "{$topCompany['company']} has the highest uninspected laptop backlog at ".number_format($topCompany['units'])." units".($share > 0 ? " ({$share}% of the listed backlog)." : '.');
        }

        return array_slice(array_values(array_unique($insights)), 0, 4);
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
