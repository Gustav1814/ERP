<?php

namespace App\Services\Crm;

use App\Models\User;
use Illuminate\Support\Carbon;

class ExecutiveReportAssembler
{
    public function __construct(
        private readonly ExecutiveReportDataQueries $queries,
        private readonly ExecutiveReportInsightGenerator $insights,
        private readonly ExecutiveReportWorkflowDetail $workflowDetail,
        private readonly ItadDashboardService $itadDashboardService,
        private readonly MarketplaceDashboardService $marketplaceDashboardService,
        private readonly DockDashboardService $dockDashboardService,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function assemble(User $user, string $period, ?string $from = null, ?string $to = null): array
    {
        [$start, $end, $label] = $this->queries->dateRange($period, $from, $to);
        $prior = $this->queries->priorPeriod($start, $end);

        $summary = $this->queries->summary($start, $end);
        $priorSummary = $this->queries->summary($prior['start'], $prior['end']);

        $itad = $this->itadDashboardService->buildMetricsSummary($user);
        $marketplace = $this->marketplaceDashboardService->buildMetricsSummary($user);
        $dock = $this->dockDashboardService->buildMetricsSummary();

        $attention = [
            'sla_attention' => (int) ($itad['sla_attention'] ?? 0),
            'uninspected_units' => (int) ($itad['uninspected_units'] ?? 0),
            'marketplace_ready' => (int) ($itad['marketplace_ready'] ?? 0),
            'ready_to_push' => (int) ($marketplace['ready_to_push'] ?? 0),
            'pending_processing_rows' => (int) ($marketplace['pending_processing_rows'] ?? 0),
            'returns_today' => (int) ($marketplace['returns_today'] ?? 0),
            'sorting_in_progress' => (int) ($dock['sorting_in_progress'] ?? 0),
            'scheduled_pickups' => (int) ($dock['scheduled_pickups'] ?? 0),
        ];

        $marketplaceCurrent = $this->queries->marketplaceCurrentStages();
        $pushed = (int) ($summary['marketplace_pushed_rows'] ?? 0);
        $processed = (int) ($summary['marketplace_processed_rows'] ?? 0);
        $listed = (int) ($summary['marketplace_listed_rows'] ?? 0);

        $conversions = [
            'pushed_to_processed_pct' => $pushed > 0 ? round(($processed / $pushed) * 100, 1) : null,
            'processed_to_listed_pct' => $processed > 0 ? round(($listed / $processed) * 100, 1) : null,
        ];

        $dashboardSummary = DashboardSummaryQueries::build(5);
        $workflowDetail = $this->workflowDetail->build($user, $start, $end);

        return [
            'title' => 'ERP Executive '.$label.' Report',
            'period_label' => $label,
            'start' => $start,
            'end' => $end,
            'prior_start' => $prior['start'],
            'prior_end' => $prior['end'],
            'generated_at' => now(),
            'insights' => $this->insights->generate($summary, $priorSummary, $attention, $conversions, $workflowDetail, strtolower($label)),
            'kpis' => $this->insights->kpiScorecard($summary, $priorSummary),
            'summary' => $summary,
            'attention' => $attention,
            'conversions' => $conversions,
            'pipeline' => [
                'dock' => $dock,
                'itad' => $itad,
                'marketplace_current' => $marketplaceCurrent,
                'marketplace_period' => $this->queries->marketplacePeriodActivity($start, $end),
            ],
            'industry_mix' => $dashboardSummary['industry_data']->values()->all(),
            'chart_datasets' => [
                'daily_trend' => $this->queries->dailyTrend($start, $end),
                'marketplace_pipeline' => $marketplaceCurrent,
                'workflow_mix' => $this->queries->workflowMixByPhase($start, $end),
                'top_companies' => $this->queries->topCompanies($start, $end, 8),
            ],
            'workflow_detail' => $workflowDetail,
            'appendix' => [
                'top_companies' => $this->queries->topCompanies($start, $end, 10),
                'recent_orders' => $this->queries->recentOrders($start, $end, 15),
            ],
        ];
    }

    public function filename(string $periodLabel, Carbon $start, Carbon $end, string $extension): string
    {
        return 'erp-executive-'.strtolower($periodLabel).'-'.$start->toDateString().'-to-'.$end->toDateString().'.'.$extension;
    }
}
