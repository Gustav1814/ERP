<?php

namespace Tests\Unit;

use App\Services\Crm\ErpOrderStatusService;
use App\Services\Crm\ItadDashboardClassifier;
use App\Services\Notifications\BusinessDayCalculator;
use Carbon\Carbon;
use Tests\TestCase;

class ItadDashboardClassifierTest extends TestCase
{
    private ItadDashboardClassifier $classifier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->classifier = new ItadDashboardClassifier(
            new ErpOrderStatusService,
            new BusinessDayCalculator,
        );
    }

    public function test_visible_services_follow_itad_permissions(): void
    {
        $visible = $this->classifier->visibleServices([
            'dashboard.view',
            'itad.serialization.view',
            'itad.data_wipe.view',
        ]);

        $this->assertSame(['itad_serialization', 'data_wipe'], $visible);
    }

    public function test_orders_without_sorting_complete_are_excluded_from_queues(): void
    {
        $matches = $this->classifier->orderMatchesServiceStage(
            'data_wipe',
            'pending',
            ['serialization' => 'serialization_in_progress', 'data_wipe' => 'data_wipe_pending'],
            ['Data Wipe'],
            ['Summary with Serial Numbers of data devices'],
            false,
            false,
        );

        $this->assertFalse($matches);
    }

    public function test_itad_serialization_applies_to_every_order_type(): void
    {
        $summaryOnly = $this->classifier->orderMatchesServiceStage(
            'itad_serialization',
            'pending',
            ['serialization' => 'serialization_completed', 'itad_serialization' => 'itad_serialization_pending'],
            ['Data Wipe'],
            ['Summary Only'],
            false,
            false,
        );

        $serialSummary = $this->classifier->orderMatchesServiceStage(
            'itad_serialization',
            'pending',
            ['serialization' => 'serialization_completed', 'itad_serialization' => 'itad_serialization_pending'],
            ['Data Wipe'],
            ['Summary with Serial Numbers of data devices'],
            false,
            false,
        );

        $defaultSerialization = $this->classifier->orderMatchesServiceStage(
            'itad_serialization',
            'pending',
            ['serialization' => 'serialization_completed', 'itad_serialization' => 'itad_serialization_pending'],
            ['Data Wipe'],
            [],
            false,
            false,
        );

        $this->assertTrue($summaryOnly);
        $this->assertTrue($serialSummary);
        $this->assertTrue($defaultSerialization);
    }

    public function test_itad_serialization_workflow_is_required_for_all_orders(): void
    {
        $statusService = new ErpOrderStatusService;

        $this->assertTrue($statusService->requiresItadSerializationWorkflow([]));
        $this->assertTrue($statusService->requiresItadSerializationWorkflow(['Summary Only']));
    }

    public function test_sla_rows_use_track_activity_and_exclude_completed_work(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-06-23 12:00:00', 'America/New_York'));

        $startedAt = Carbon::parse('2026-06-09 09:00:00', 'America/New_York')->toIso8601String();
        $attention = $this->classifier->isSlaAttentionTrack(
            'itad_serialization',
            'itad_serialization_in_progress',
            [
                'itad_serialization' => [
                    'updated_at' => $startedAt,
                ],
            ],
            ['itad_serialization'],
        );

        $completed = $this->classifier->isSlaAttentionTrack(
            'itad_serialization',
            'itad_serialization_completed',
            [
                'itad_serialization' => [
                    'updated_at' => $startedAt,
                ],
            ],
            ['itad_serialization'],
        );

        $this->assertTrue($attention);
        $this->assertFalse($completed);

        Carbon::setTestNow();
    }

    public function test_marketplace_ready_requires_completed_itad_tracks(): void
    {
        $ready = $this->classifier->orderMarketplaceReady(
            [
                'serialization' => 'serialization_completed',
                'data_wipe' => 'data_wipe_completed',
                'itad_serialization' => 'itad_serialization_completed',
            ],
            ['Data Wipe'],
            ['Summary with Serial Numbers of data devices'],
            true,
        );

        $blocked = $this->classifier->orderMarketplaceReady(
            [
                'serialization' => 'serialization_completed',
                'data_wipe' => 'data_wipe_in_progress',
                'itad_serialization' => 'itad_serialization_completed',
            ],
            ['Data Wipe'],
            ['Summary with Serial Numbers of data devices'],
            true,
        );

        $this->assertTrue($ready);
        $this->assertFalse($blocked);
    }
}
