<?php

namespace Tests\Unit;

use App\Services\Crm\DockDashboardService;
use Tests\TestCase;

class DockDashboardServiceTest extends TestCase
{
    public function test_build_returns_expected_payload_shape(): void
    {
        $service = new DockDashboardService;
        $payload = $service->build();

        $this->assertArrayHasKey('generated_at', $payload);
        $this->assertArrayHasKey('metrics', $payload);
        $this->assertArrayHasKey('pickups_by_day', $payload);
        $this->assertCount(7, $payload['pickups_by_day']);
        $this->assertArrayHasKey('pending_rows', $payload);
        $this->assertArrayHasKey('in_progress_rows', $payload);
    }

    public function test_build_metrics_summary_matches_build_metrics(): void
    {
        $service = new DockDashboardService;
        $payload = $service->build();
        $summary = $service->buildMetricsSummary();

        $this->assertSame($payload['metrics']['in_progress_count'], $summary['sorting_in_progress']);
        $this->assertSame($payload['metrics']['week_pickups_count'], $summary['scheduled_pickups']);
    }
}
