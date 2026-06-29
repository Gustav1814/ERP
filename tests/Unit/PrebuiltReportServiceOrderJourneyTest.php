<?php

namespace Tests\Unit;

use App\Services\Crm\PrebuiltReportService;
use ReflectionMethod;
use Tests\TestCase;

class PrebuiltReportServiceOrderJourneyTest extends TestCase
{
    public function test_sort_journey_events_follows_order_inbound_itad_marketplace(): void
    {
        $service = new PrebuiltReportService;
        $method = new ReflectionMethod(PrebuiltReportService::class, 'sortJourneyEvents');
        $method->setAccessible(true);

        /** @var array<int, array<string, mixed>> $sorted */
        $sorted = $method->invoke($service, [
            [
                'workflow' => 'Marketplace',
                'stage' => 'Pending Processing',
                'journey_phase' => 40,
                'journey_sort' => 10,
                'occurred_at' => '2026-06-18T10:00:00+00:00',
            ],
            [
                'workflow' => 'Inbound Asset Processing',
                'stage' => 'Pickup scheduled',
                'journey_phase' => 20,
                'journey_sort' => 5,
                'occurred_at' => '2026-05-19T00:00:00+00:00',
            ],
            [
                'workflow' => 'ITAD',
                'stage' => 'Data wipe',
                'journey_phase' => 30,
                'journey_sort' => 20,
                'occurred_at' => '2026-06-17T12:00:00+00:00',
            ],
            [
                'workflow' => 'Order',
                'stage' => 'Order created',
                'journey_phase' => 10,
                'journey_sort' => 0,
                'occurred_at' => '2026-05-20T08:00:00+00:00',
            ],
            [
                'workflow' => 'Inbound Asset Processing',
                'stage' => 'Inbound asset processing',
                'journey_phase' => 20,
                'journey_sort' => 20,
                'occurred_at' => '2026-06-17T09:00:00+00:00',
            ],
        ]);

        $this->assertSame(
            ['Order', 'Inbound Asset Processing', 'Inbound Asset Processing', 'ITAD', 'Marketplace'],
            array_column($sorted, 'workflow'),
        );
        $this->assertArrayNotHasKey('journey_phase', $sorted[0]);
        $this->assertArrayNotHasKey('journey_sort', $sorted[0]);
    }
}
