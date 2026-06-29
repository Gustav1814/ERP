<?php

namespace Tests\Unit;

use App\Models\User;
use App\Services\Crm\DockDashboardService;
use App\Services\Crm\ExecutiveReportDataQueries;
use App\Services\Crm\ExecutiveReportWorkflowDetail;
use App\Services\Crm\ItadDashboardService;
use App\Services\Crm\MarketplaceDashboardService;
use Illuminate\Support\Carbon;
use Mockery;
use Tests\TestCase;

class ExecutiveReportWorkflowDetailTest extends TestCase
{
    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_build_normalizes_dashboard_queue_payloads(): void
    {
        $start = Carbon::parse('2026-06-01')->startOfDay();
        $end = Carbon::parse('2026-06-30')->endOfDay();
        $user = new User(['name' => 'Reporter', 'email' => 'reporter@example.com']);

        $queries = Mockery::mock(ExecutiveReportDataQueries::class);
        $queries->shouldReceive('workflowRowsForTracks')
            ->with($start, $end, ['scheduled', 'serialization'])
            ->andReturn([['workflow' => 'Scheduled', 'status' => 'Pending', 'events' => 1, 'orders' => 1, 'latest' => '2026-06-10']]);
        $queries->shouldReceive('workflowRowsForTracks')
            ->with($start, $end, ['itad_serialization', 'data_wipe', 'physical_destruction', 'buyback'])
            ->andReturn([]);
        $queries->shouldReceive('marketplaceCurrentStages')->andReturn([['stage' => 'Ready', 'rows' => 2]]);
        $queries->shouldReceive('marketplacePeriodActivity')->with($start, $end)->andReturn([['stage' => 'Pushed', 'total' => 3]]);
        $queries->shouldReceive('recentMarketplaceRows')->with($start, $end, 30)->andReturn([]);
        $queries->shouldReceive('deviceBreakdown')->andReturn([]);
        $queries->shouldReceive('uninspectedByCompany')->with(15)->andReturn([]);
        $queries->shouldReceive('workflowRows')->with($start, $end)->andReturn([]);
        $queries->shouldReceive('recentWorkflowEvents')->with($start, $end, 30)->andReturn([]);
        $queries->shouldReceive('workerActivity')->with($start, $end, 20)->andReturn([]);
        $queries->shouldReceive('dateOnly')->andReturnUsing(fn ($value) => (string) $value);

        $dock = Mockery::mock(DockDashboardService::class);
        $dock->shouldReceive('build')->once()->andReturn([
            'pending_rows' => [[
                'source_order_id' => 'ORD-100',
                'company_name' => 'Acme Corp',
                'stage_label' => 'Pending processing',
                'status' => 'serialization_pending',
                'updated_at' => '2026-06-12 10:00:00',
            ]],
            'in_progress_rows' => [],
            'pickups_by_day' => [[
                'date_label' => 'Mon Jun 16',
                'key' => '2026-06-16',
                'orders' => [[
                    'source_order_id' => 'ORD-200',
                    'company_name' => 'Beta LLC',
                    'pickup_date' => '2026-06-16',
                ]],
            ]],
        ]);

        $itad = Mockery::mock(ItadDashboardService::class);
        $itad->shouldReceive('build')->once()->with($user)->andReturn([
            'service_queues' => [[
                'service' => 'data_wipe',
                'label' => 'Data Wipe',
                'counts' => ['pending' => 1, 'in_progress' => 0, 'completed' => 0],
                'rows' => [
                    'pending' => [[
                        'source_order_id' => 'ORD-300',
                        'company_name' => 'Gamma Inc',
                        'status' => 'data_wipe_pending',
                        'updated_at' => '2026-06-11',
                    ]],
                    'in_progress' => [],
                    'completed' => [],
                ],
            ]],
        ]);

        $marketplace = Mockery::mock(MarketplaceDashboardService::class);
        $marketplace->shouldReceive('build')->once()->with($user)->andReturn([
            'order_queues' => [
                'ready_to_push' => [[
                    'source_order_id' => 'ORD-400',
                    'company_name' => 'Delta Co',
                    'status' => 'ready',
                    'updated_at' => '2026-06-13',
                ]],
                'pending_blocked' => [],
                'already_pushed' => [],
            ],
        ]);

        $detail = new ExecutiveReportWorkflowDetail($queries, $dock, $itad, $marketplace);
        $payload = $detail->build($user, $start, $end);

        $this->assertSame('ORD-100', $payload['inbound']['pending_queue'][0]['source_order_id']);
        $this->assertSame('Acme Corp', $payload['inbound']['pending_queue'][0]['company_name']);
        $this->assertSame('ORD-200', $payload['inbound']['week_pickups'][0]['source_order_id']);
        $this->assertSame('Mon Jun 16', $payload['inbound']['week_pickups'][0]['status']);

        $this->assertSame('ORD-300', $payload['itad']['service_queues'][0]['rows']['pending'][0]['source_order_id']);
        $this->assertSame('Pending', $payload['itad']['service_queues'][0]['rows']['pending'][0]['stage']);

        $this->assertSame('ORD-400', $payload['marketplace']['order_queues']['ready_to_push'][0]['source_order_id']);
        $this->assertSame('Ready to push', $payload['marketplace']['order_queues']['ready_to_push'][0]['stage']);

        $this->assertArrayHasKey('devices', $payload);
        $this->assertArrayHasKey('activity', $payload);
    }
}
