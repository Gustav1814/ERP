<?php

namespace Tests\Unit;

use App\Services\Crm\ExecutiveReportInsightGenerator;
use Tests\TestCase;

class ExecutiveReportInsightGeneratorTest extends TestCase
{
    private ExecutiveReportInsightGenerator $generator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->generator = new ExecutiveReportInsightGenerator;
    }

    public function test_kpi_scorecard_calculates_percent_change(): void
    {
        $rows = $this->generator->kpiScorecard(
            ['new_orders' => 12, 'workflow_events' => 40, 'marketplace_processed_rows' => 0, 'marketplace_listed_rows' => 0, 'returned_rows' => 0, 'uninspected_units' => 5],
            ['new_orders' => 8, 'workflow_events' => 50, 'marketplace_processed_rows' => 0, 'marketplace_listed_rows' => 0, 'returned_rows' => 0, 'uninspected_units' => 5],
        );

        $newOrders = collect($rows)->firstWhere('key', 'new_orders');
        $this->assertSame(50.0, $newOrders['change_pct']);
    }

    public function test_generate_insights_include_deltas_and_attention_items(): void
    {
        $insights = $this->generator->generate(
            ['new_orders' => 10, 'workflow_events' => 20, 'marketplace_processed_rows' => 4, 'marketplace_listed_rows' => 2, 'uninspected_units' => 3],
            ['new_orders' => 5, 'workflow_events' => 10, 'marketplace_processed_rows' => 0, 'marketplace_listed_rows' => 0, 'uninspected_units' => 1],
            ['sla_attention' => 2, 'pending_processing_rows' => 7, 'sorting_in_progress' => 0, 'returns_today' => 0],
            ['pushed_to_processed_pct' => 50.0, 'processed_to_listed_pct' => 50.0],
            'monthly',
        );

        $this->assertNotEmpty($insights);
        $this->assertTrue(collect($insights)->contains(fn ($line) => str_contains($line, 'New orders')));
        $this->assertTrue(collect($insights)->contains(fn ($line) => str_contains($line, 'uninspected')));
        $this->assertTrue(collect($insights)->contains(fn ($line) => str_contains($line, 'SLA')));
    }
}
