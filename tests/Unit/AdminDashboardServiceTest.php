<?php

namespace Tests\Unit;

use App\Http\Controllers\Api\Crm\AdminDashboardController;
use App\Models\User;
use App\Services\Crm\AdminDashboardService;
use App\Services\Crm\DockDashboardService;
use App\Services\Crm\ItadDashboardService;
use App\Services\Crm\MarketplaceDashboardService;
use Illuminate\Http\Request;
use Mockery;
use Tests\TestCase;

class AdminDashboardServiceTest extends TestCase
{
    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    public function test_build_shapes_admin_payload_and_workflow_attention(): void
    {
        $itad = Mockery::mock(ItadDashboardService::class);
        $itad->shouldReceive('buildMetricsSummary')
            ->once()
            ->andReturn([
                'active_orders' => 4,
                'sla_attention' => 2,
                'marketplace_ready' => 1,
                'uninspected_units' => 7,
            ]);

        $marketplace = Mockery::mock(MarketplaceDashboardService::class);
        $marketplace->shouldReceive('buildMetricsSummary')
            ->once()
            ->andReturn([
                'ready_to_push' => 3,
                'pending_processing_rows' => 8,
                'returns_today' => 1,
            ]);

        $dock = Mockery::mock(DockDashboardService::class);
        $dock->shouldReceive('buildMetricsSummary')
            ->once()
            ->andReturn([
                'sorting_in_progress' => 5,
                'scheduled_pickups' => 2,
            ]);

        $service = new AdminDashboardService($itad, $marketplace, $dock);
        $user = new User(['name' => 'Admin', 'email' => 'admin@example.com']);

        $payload = $service->build($user, ['dashboard.view']);

        $this->assertArrayHasKey('generated_at', $payload);
        $expectedAttention =
            $payload['workflow_health']['itad']['sla_attention']
            + $payload['workflow_health']['marketplace']['returns_today']
            + $payload['workflow_health']['dock']['sorting_in_progress'];
        $this->assertSame($expectedAttention, $payload['metrics']['workflow_attention']);
        $this->assertSame(4, $payload['workflow_health']['itad']['active_orders']);
        $this->assertSame(7, $payload['workflow_health']['itad']['uninspected_units']);
        $this->assertSame(3, $payload['workflow_health']['marketplace']['ready_to_push']);
        $this->assertArrayNotHasKey('users_by_role', $payload);
        $this->assertArrayNotHasKey('recent_activity', $payload);
        $this->assertSame([], $payload['admin_links']);
    }

    public function test_build_includes_permission_gated_sections(): void
    {
        $itad = Mockery::mock(ItadDashboardService::class);
        $itad->shouldReceive('buildMetricsSummary')->andReturn([
            'active_orders' => 0,
            'sla_attention' => 0,
            'marketplace_ready' => 0,
            'uninspected_units' => 0,
        ]);

        $marketplace = Mockery::mock(MarketplaceDashboardService::class);
        $marketplace->shouldReceive('buildMetricsSummary')->andReturn([
            'ready_to_push' => 0,
            'pending_processing_rows' => 0,
            'returns_today' => 0,
        ]);

        $dock = Mockery::mock(DockDashboardService::class);
        $dock->shouldReceive('buildMetricsSummary')->andReturn([
            'sorting_in_progress' => 0,
            'scheduled_pickups' => 0,
        ]);

        $service = new AdminDashboardService($itad, $marketplace, $dock);
        $user = new User(['name' => 'Admin', 'email' => 'admin@example.com']);

        $payload = $service->build($user, [
            'dashboard.view',
            'users.manage',
            'auditlogs.view',
            'settings.view',
        ]);

        $this->assertArrayHasKey('users_count', $payload['metrics']);
        $this->assertArrayHasKey('active_users_7d', $payload['metrics']);
        $this->assertArrayHasKey('users_by_role', $payload);
        $this->assertArrayHasKey('recent_activity', $payload);
        $this->assertCount(3, $payload['admin_links']);
        $this->assertSame('users', $payload['admin_links'][0]['route']);
        $this->assertSame('activity', $payload['admin_links'][1]['route']);
        $this->assertSame('settings/notifications', $payload['admin_links'][2]['route']);
    }

    public function test_controller_rejects_non_admin_users(): void
    {
        $service = Mockery::mock(AdminDashboardService::class);
        $service->shouldNotReceive('build');

        $controller = new AdminDashboardController($service);
        $user = Mockery::mock(User::class);
        $user->shouldReceive('hasRole')->andReturn(false);

        $request = Request::create('/api/v1/crm/dashboard/admin', 'GET');
        $request->setUserResolver(fn () => $user);

        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);

        try {
            $controller->show($request);
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(403, $exception->getStatusCode());

            throw $exception;
        }
    }
}
