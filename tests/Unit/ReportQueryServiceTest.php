<?php

namespace Tests\Unit;

use App\Services\Crm\ReportQueryService;
use Tests\TestCase;

class ReportQueryServiceTest extends TestCase
{
    public function test_filter_options_respects_dependent_filters(): void
    {
        $service = new ReportQueryService;

        $records = [
            [
                '__dataset' => 'orders',
                'source_order_id' => 'A',
                'serialization_status' => 'serialization in progress',
                'pickup_date' => '2026-06-10',
            ],
            [
                '__dataset' => 'orders',
                'source_order_id' => 'B',
                'serialization_status' => 'serialization completed',
                'pickup_date' => '2026-06-12',
            ],
        ];

        $method = new \ReflectionMethod(ReportQueryService::class, 'applyFilters');
        $method->setAccessible(true);

        /** @var array<int, array<string, mixed>> $filtered */
        $filtered = $method->invoke($service, $records, [[
            'dataset' => 'orders',
            'fieldId' => 'serialization_status',
            'operator' => 'equals',
            'value' => 'serialization in progress',
        ]]);

        $this->assertCount(1, $filtered);
        $this->assertSame('A', $filtered[0]['source_order_id']);
    }
}
