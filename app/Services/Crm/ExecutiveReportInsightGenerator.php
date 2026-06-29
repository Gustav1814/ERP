<?php

namespace App\Services\Crm;

class ExecutiveReportInsightGenerator
{
    /**
     * @param  array<string, int>  $summary
     * @param  array<string, int>  $priorSummary
     * @param  array<string, mixed>  $attention
     * @param  array<string, mixed>  $conversions
     * @return list<string>
     */
    public function generate(
        array $summary,
        array $priorSummary,
        array $attention,
        array $conversions,
        string $periodLabel,
    ): array {
        $insights = [];

        $newOrders = (int) ($summary['new_orders'] ?? 0);
        $priorOrders = (int) ($priorSummary['new_orders'] ?? 0);
        $insights[] = $this->deltaSentence('New orders', $newOrders, $priorOrders, $periodLabel);

        $workflowEvents = (int) ($summary['workflow_events'] ?? 0);
        $priorWorkflow = (int) ($priorSummary['workflow_events'] ?? 0);
        $insights[] = $this->deltaSentence('Workflow events', $workflowEvents, $priorWorkflow, $periodLabel);

        $processed = (int) ($summary['marketplace_processed_rows'] ?? 0);
        $listed = (int) ($summary['marketplace_listed_rows'] ?? 0);
        if ($processed > 0) {
            $rate = round(($listed / $processed) * 100);
            $insights[] = "Marketplace listing conversion in period: {$listed} of {$processed} processed rows listed ({$rate}%).";
        } else {
            $insights[] = 'No marketplace rows were processed during this reporting period.';
        }

        $uninspected = (int) ($summary['uninspected_units'] ?? 0);
        if ($uninspected > 0) {
            $insights[] = "{$uninspected} laptop units remain uninspected and need a next-step assignment.";
        }

        $slaAttention = (int) ($attention['sla_attention'] ?? 0);
        if ($slaAttention > 0) {
            $insights[] = "{$slaAttention} ITAD queue items need leadership attention based on SLA thresholds.";
        }

        $pendingMarketplace = (int) ($attention['pending_processing_rows'] ?? 0);
        if ($pendingMarketplace > 0) {
            $insights[] = "{$pendingMarketplace} marketplace rows are waiting in pending processing.";
        }

        $sortingInProgress = (int) ($attention['sorting_in_progress'] ?? 0);
        if ($sortingInProgress > 0) {
            $insights[] = "{$sortingInProgress} orders are currently in inbound sorting in progress.";
        }

        $returnsToday = (int) ($attention['returns_today'] ?? 0);
        if ($returnsToday > 0) {
            $insights[] = "{$returnsToday} marketplace returns were recorded today and may need review.";
        }

        return array_values(array_slice(array_unique($insights), 0, 6));
    }

  /**
     * @return array<int, array{key: string, label: string, value: int, prior: int, change_pct: ?float}>
     */
    public function kpiScorecard(array $summary, array $priorSummary): array
    {
        $labels = [
            'new_orders' => 'New orders',
            'workflow_events' => 'Workflow events',
            'marketplace_processed_rows' => 'Marketplace processed',
            'marketplace_listed_rows' => 'Marketplace listed',
            'returned_rows' => 'Returns',
            'uninspected_units' => 'Uninspected laptops',
        ];

        $rows = [];
        foreach ($labels as $key => $label) {
            $value = (int) ($summary[$key] ?? 0);
            $prior = (int) ($priorSummary[$key] ?? 0);
            $rows[] = [
                'key' => $key,
                'label' => $label,
                'value' => $value,
                'prior' => $prior,
                'change_pct' => $this->percentChange($value, $prior),
            ];
        }

        return $rows;
    }

    private function deltaSentence(string $metric, int $current, int $prior, string $periodLabel): string
    {
        if ($prior === 0 && $current === 0) {
            return "{$metric} were flat at zero during this {$periodLabel} period.";
        }

        if ($prior === 0) {
            return "{$metric} reached {$current} in this period (no activity in the prior comparison window).";
        }

        $change = $this->percentChange($current, $prior);
        if ($change === null) {
            return "{$metric}: {$current} in period.";
        }

        $direction = $change >= 0 ? 'rose' : 'fell';
        $abs = abs($change);

        return "{$metric} {$direction} {$abs}% vs the prior {$periodLabel} window ({$current} vs {$prior}).";
    }

    private function percentChange(int $current, int $prior): ?float
    {
        if ($prior === 0) {
            return null;
        }

        return round((($current - $prior) / $prior) * 100, 1);
    }
}
