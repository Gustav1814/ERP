<?php

namespace Tests\Unit;

use App\Services\Crm\ErpOrderStatusService;
use App\Services\Crm\ItadDashboardClassifier;
use App\Services\Crm\MarketplaceDashboardClassifier;
use App\Services\Notifications\BusinessDayCalculator;
use App\Support\MarketplaceServiceExclusion;
use Tests\TestCase;

class MarketplaceDashboardClassifierTest extends TestCase
{
    private MarketplaceDashboardClassifier $classifier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->classifier = new MarketplaceDashboardClassifier(
            new ItadDashboardClassifier(
                new ErpOrderStatusService,
                new BusinessDayCalculator,
            ),
        );
    }

    public function test_pending_processing_requires_row_push_without_processing_or_listed_pk(): void
    {
        $stage = $this->classifier->classifyRowStage([
            'marketplace_pushed_at' => '2026-06-20 10:00:00',
            'marketplace_processed_at' => null,
            'pk_status' => 'Move to Recycle',
            'returned' => 0,
            'pulled' => 0,
        ], []);

        $this->assertSame('pending_processing', $stage);
    }

    public function test_pending_processing_excludes_listed_pk_status(): void
    {
        $stage = $this->classifier->classifyRowStage([
            'marketplace_pushed_at' => '2026-06-20 10:00:00',
            'marketplace_processed_at' => null,
            'pk_status' => 'FBA Listing Created',
            'returned' => 0,
            'pulled' => 0,
        ], []);

        $this->assertNull($stage);
    }

    public function test_processed_excludes_active_listings_and_sold_rows(): void
    {
        $processed = $this->classifier->classifyRowStage([
            'marketplace_pushed_at' => '2026-06-20 10:00:00',
            'marketplace_processed_at' => '2026-06-21 10:00:00',
            'marketplace_listing_status' => 'Pending Listing',
            'returned' => 0,
            'pulled' => 0,
        ], []);

        $listed = $this->classifier->classifyRowStage([
            'marketplace_pushed_at' => '2026-06-20 10:00:00',
            'marketplace_processed_at' => '2026-06-21 10:00:00',
            'marketplace_listing_status' => 'Active Listing',
            'returned' => 0,
            'pulled' => 0,
        ], []);

        $sold = $this->classifier->classifyRowStage([
            'marketplace_pushed_at' => '2026-06-20 10:00:00',
            'marketplace_processed_at' => '2026-06-21 10:00:00',
            'marketplace_listing_status' => 'Sold',
            'returned' => 0,
            'pulled' => 0,
        ], []);

        $this->assertSame('processed', $processed);
        $this->assertSame('listed', $listed);
        $this->assertSame('sold', $sold);
    }

    public function test_returns_and_returns_today_use_returned_flags(): void
    {
        $stage = $this->classifier->classifyRowStage([
            'marketplace_pushed_at' => '2026-06-20 10:00:00',
            'marketplace_processed_at' => '2026-06-21 10:00:00',
            'returned' => 1,
            'returned_date' => '2026-06-23',
            'pulled' => 0,
        ], []);

        $this->assertSame('returns', $stage);
        $this->assertTrue($this->classifier->rowIsReturned([
            'returned' => 1,
        ]));
    }

    public function test_excluded_rows_do_not_enter_actionable_workflow_stages(): void
    {
        $stage = $this->classifier->classifyRowStage([
            'device_type' => 'Laptop',
            'marketplace_pushed_at' => null,
            'returned' => 0,
            'pulled' => 0,
        ], [MarketplaceServiceExclusion::LAPTOP_PHYSICAL_DESTRUCTION_SERVICE]);

        $this->assertSame('excluded', $stage);
    }

    public function test_order_marketplace_ready_reuses_itad_classifier_rules(): void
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
            ],
            ['Data Wipe'],
            ['Summary with Serial Numbers of data devices'],
            true,
        );

        $this->assertTrue($ready);
        $this->assertFalse($blocked);
    }
}
