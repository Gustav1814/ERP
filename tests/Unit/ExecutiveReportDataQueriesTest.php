<?php

namespace Tests\Unit;

use App\Services\Crm\ExecutiveReportDataQueries;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class ExecutiveReportDataQueriesTest extends TestCase
{
    public function test_prior_period_matches_selected_window_length(): void
    {
        $queries = new ExecutiveReportDataQueries;
        $start = Carbon::parse('2026-06-10')->startOfDay();
        $end = Carbon::parse('2026-06-16')->endOfDay();

        $prior = $queries->priorPeriod($start, $end);

        $this->assertSame('2026-06-03', $prior['start']->toDateString());
        $this->assertSame('2026-06-09', $prior['end']->toDateString());
    }
}
