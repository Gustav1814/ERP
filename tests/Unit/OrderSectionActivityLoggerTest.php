<?php

namespace Tests\Unit;

use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderSectionActivityLogger;
use PHPUnit\Framework\TestCase;

class OrderSectionActivityLoggerTest extends TestCase
{
    public function test_pickup_details_snapshot_includes_order_and_inventory_fields(): void
    {
        $order = new ErpOrder([
            'pickup_date' => '2026-06-08',
            'pickup_address_id' => 12,
            'pickup_inbound_source' => 'pallets',
            'pickup_inbound_count' => 3,
            'pickup_total_weight_lbs' => 150.5,
        ]);

        $snapshot = OrderSectionActivityLogger::pickupDetailsSnapshot($order, [
            'pickup_by' => 'UPS',
            'tracking_number' => '1Z999',
            'account_manager' => 'Alex',
            'delivered_date' => '2026-06-09',
            'bol' => 'BOL-1',
        ]);

        $this->assertSame('2026-06-08', $snapshot['pickup_date']);
        $this->assertSame(12, $snapshot['pickup_address_id']);
        $this->assertSame('UPS', $snapshot['pickup_by']);
        $this->assertSame('1Z999', $snapshot['tracking_number']);
    }

    public function test_summary_table_snapshot_includes_row_details(): void
    {
        $snapshot = OrderSectionActivityLogger::summaryTableSnapshot([
            'summary_layout' => 'detailed',
            'devices' => [
                [
                    'inventory_type' => 'Laptop',
                    'summary' => [
                        'order_id' => 'HB058041-1',
                        'device_type' => 'Laptop',
                        'serial_number' => 'SN001',
                        'location' => 'A1',
                    ],
                ],
                [
                    'inventory_type' => 'Desktop',
                    'summary' => ['order_id' => 'HB058041-2', 'device_type' => 'Desktop'],
                ],
            ],
            'simple_summary' => [],
        ]);

        $this->assertSame('detailed', $snapshot['summary_layout']);
        $this->assertCount(2, $snapshot['device_rows']);
        $this->assertSame('HB058041-1', $snapshot['device_rows'][0]['order_id']);
        $this->assertSame('SN001', $snapshot['device_rows'][0]['serial_number']);
        $this->assertSame([], $snapshot['simple_rows']);
    }
}
