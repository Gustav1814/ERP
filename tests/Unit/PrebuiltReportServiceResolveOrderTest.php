<?php

namespace Tests\Unit;

use App\Services\Crm\PrebuiltReportService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class PrebuiltReportServiceResolveOrderTest extends TestCase
{
    private PrebuiltReportService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new PrebuiltReportService;
    }

    public function test_resolve_order_returns_null_for_blank_query(): void
    {
        $this->assertNull($this->service->resolveOrder(''));
        $this->assertNull($this->service->resolveOrder('   '));
    }

    public function test_resolve_order_looks_up_numeric_id_and_source_order_id(): void
    {
        if (! Schema::hasTable('erp_orders')) {
            $this->markTestSkipped('erp_orders table is not available.');
        }

        $order = DB::table('erp_orders')
            ->whereNull('deleted_at')
            ->select(['id', 'source_order_id'])
            ->first();

        if (! $order) {
            $this->markTestSkipped('No active erp_orders rows available.');
        }

        $byId = $this->service->resolveOrder((string) $order->id);
        $this->assertNotNull($byId);
        $this->assertSame((int) $order->id, $byId['id']);

        if (! empty($order->source_order_id)) {
            $bySource = $this->service->resolveOrder((string) $order->source_order_id);
            $this->assertNotNull($bySource);
            $this->assertSame((int) $order->id, $bySource['id']);
            $this->assertSame(strtolower((string) $order->source_order_id), strtolower($bySource['source_order_id']));
        }
    }

    public function test_resolve_order_returns_null_for_unknown_order(): void
    {
        if (! Schema::hasTable('erp_orders')) {
            $this->markTestSkipped('erp_orders table is not available.');
        }

        $this->assertNull($this->service->resolveOrder('HB_DOES_NOT_EXIST_999999'));
    }
}
