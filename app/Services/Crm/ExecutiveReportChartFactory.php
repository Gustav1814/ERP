<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ExecutiveReportChartFactory
{
    /**
     * @param  array<string, mixed>  $chartDatasets
     * @return array<string, string> base64-encoded PNG images keyed by chart id
     */
    public function build(array $chartDatasets): array
    {
        $charts = [];

        $dailyTrend = $chartDatasets['daily_trend'] ?? [];
        if ($dailyTrend !== []) {
            $charts['daily_trend'] = $this->fetchChart($this->dailyTrendConfig($dailyTrend));
        }

        $marketplace = $chartDatasets['marketplace_pipeline'] ?? [];
        if ($marketplace !== []) {
            $charts['marketplace_pipeline'] = $this->fetchChart($this->barConfig(
                array_column($marketplace, 'stage'),
                array_column($marketplace, 'rows'),
                'Current marketplace pipeline',
            ));
        }

        $workflowMix = $chartDatasets['workflow_mix'] ?? [];
        if ($workflowMix !== []) {
            $charts['workflow_mix'] = $this->fetchChart($this->doughnutConfig(
                array_column($workflowMix, 'phase'),
                array_column($workflowMix, 'total'),
                'Workflow activity mix',
            ));
        }

        $topCompanies = $chartDatasets['top_companies'] ?? [];
        if ($topCompanies !== []) {
            $charts['top_companies'] = $this->fetchChart($this->horizontalBarConfig(
                array_column($topCompanies, 'company'),
                array_column($topCompanies, 'orders'),
                'Top companies by new orders',
            ));
        }

        return array_filter($charts);
    }

    /**
     * @param  array<int, array<string, int|string>>  $rows
     * @return array<string, mixed>
     */
    private function dailyTrendConfig(array $rows): array
    {
        $labels = array_map(fn ($row) => substr((string) ($row['date'] ?? ''), 5), $rows);

        return [
            'type' => 'line',
            'data' => [
                'labels' => $labels,
                'datasets' => [
                    [
                        'label' => 'New orders',
                        'data' => array_column($rows, 'new_orders'),
                        'borderColor' => '#0f766e',
                        'backgroundColor' => 'rgba(15,118,110,0.12)',
                        'fill' => true,
                        'tension' => 0.35,
                    ],
                    [
                        'label' => 'Workflow events',
                        'data' => array_column($rows, 'workflow_events'),
                        'borderColor' => '#0369a1',
                        'backgroundColor' => 'rgba(3,105,161,0.08)',
                        'fill' => false,
                        'tension' => 0.35,
                    ],
                    [
                        'label' => 'Marketplace processed',
                        'data' => array_column($rows, 'marketplace_processed'),
                        'borderColor' => '#b45309',
                        'backgroundColor' => 'rgba(180,83,9,0.08)',
                        'fill' => false,
                        'tension' => 0.35,
                    ],
                ],
            ],
            'options' => [
                'plugins' => ['title' => ['display' => true, 'text' => 'Daily activity trend']],
                'legend' => ['position' => 'bottom'],
                'scales' => ['y' => ['beginAtZero' => true]],
            ],
        ];
    }

    /**
     * @param  list<string>  $labels
     * @param  list<int|float>  $values
     * @return array<string, mixed>
     */
    private function barConfig(array $labels, array $values, string $title): array
    {
        return [
            'type' => 'bar',
            'data' => [
                'labels' => $labels,
                'datasets' => [[
                    'label' => 'Rows',
                    'data' => $values,
                    'backgroundColor' => ['#0f766e', '#0369a1', '#15803d', '#b45309', '#be123c'],
                ]],
            ],
            'options' => [
                'plugins' => ['title' => ['display' => true, 'text' => $title]],
                'legend' => ['display' => false],
                'scales' => ['y' => ['beginAtZero' => true]],
            ],
        ];
    }

    /**
     * @param  list<string>  $labels
     * @param  list<int|float>  $values
     * @return array<string, mixed>
     */
    private function doughnutConfig(array $labels, array $values, string $title): array
    {
        return [
            'type' => 'doughnut',
            'data' => [
                'labels' => $labels,
                'datasets' => [[
                    'data' => $values,
                    'backgroundColor' => ['#0f766e', '#7c3aed', '#0369a1', '#b45309'],
                ]],
            ],
            'options' => [
                'plugins' => ['title' => ['display' => true, 'text' => $title]],
                'legend' => ['position' => 'bottom'],
            ],
        ];
    }

    /**
     * @param  list<string>  $labels
     * @param  list<int|float>  $values
     * @return array<string, mixed>
     */
    private function horizontalBarConfig(array $labels, array $values, string $title): array
    {
        return [
            'type' => 'horizontalBar',
            'data' => [
                'labels' => $labels,
                'datasets' => [[
                    'label' => 'Orders',
                    'data' => $values,
                    'backgroundColor' => '#0369a1',
                ]],
            ],
            'options' => [
                'plugins' => ['title' => ['display' => true, 'text' => $title]],
                'legend' => ['display' => false],
                'scales' => ['x' => ['beginAtZero' => true]],
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $config
     */
    private function fetchChart(array $config): ?string
    {
        try {
            $response = Http::timeout(12)->get('https://quickchart.io/chart', [
                'c' => json_encode($config, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'format' => 'png',
                'width' => 720,
                'height' => 360,
                'backgroundColor' => 'white',
            ]);

            if (! $response->successful()) {
                Log::warning('Executive report chart fetch failed', ['status' => $response->status()]);

                return null;
            }

            return base64_encode($response->body());
        } catch (\Throwable $exception) {
            Log::warning('Executive report chart fetch error', ['message' => $exception->getMessage()]);

            return null;
        }
    }
}
