<?php

namespace Tests\Unit;

use App\Services\Crm\DashboardSummaryQueries;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DashboardSummaryQueriesTest extends TestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_last_seven_day_trend_always_returns_seven_chronological_days(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-06-24 15:30:00', 'UTC'));

        $trend = DashboardSummaryQueries::buildLast7DaysOrderTrend();

        $this->assertCount(7, $trend);
        $this->assertSame('2026-06-18', $trend[0]['date']);
        $this->assertSame('Thu', $trend[0]['day']);
        $this->assertSame('2026-06-24', $trend[6]['date']);
        $this->assertSame('Wed', $trend[6]['day']);
        $this->assertSame(0, $trend[0]['orders']);
    }

    public function test_last_seven_day_trend_counts_orders_inside_the_window(): void
    {
        if (! DB::getSchemaBuilder()->hasTable('erp_orders')) {
            $this->markTestSkipped('erp_orders table is not available.');
        }

        Carbon::setTestNow(Carbon::parse('2026-06-24 12:00:00', 'UTC'));

        $inWindow = DB::table('erp_orders')
            ->whereNull('deleted_at')
            ->where('created_at', '>=', '2026-06-18 00:00:00')
            ->where('created_at', '<=', '2026-06-24 23:59:59')
            ->count();

        $trend = DashboardSummaryQueries::buildLast7DaysOrderTrend();
        $summed = array_sum(array_column($trend, 'orders'));

        $this->assertSame($inWindow, $summed);
    }
}
