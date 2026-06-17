<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\AccountManager;
use App\Models\Crm\IndustryType;
use App\Models\Crm\InventoryType;
use App\Models\Crm\MarketplaceListedTypeOption;
use App\Models\Crm\MarketplaceListingStatusOption;
use App\Models\Crm\MarketplacePkStatusOption;
use App\Models\Crm\NextStepOption;
use App\Models\Crm\PickupByOption;
use App\Models\Crm\ServiceCatalog;
use Illuminate\Http\Request;

class SettingsCatalogController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $canViewSettings = $user && (
            $user->can('settings.view') || $user->can('settings.manage')
        );
        $canUseOrderServices = $user && (
            $user->can('orders.edit')
            || $user->can('orders.detail.services.view')
            || $user->can('orders.detail.services.edit')
        );
        $canUseOrderPickup = $user && (
            $user->can('orders.edit')
            || $user->can('orders.detail.pickup.view')
            || $user->can('orders.detail.pickup.edit')
        );
        $canUseSummaryTable = $user && (
            $user->can('orders.edit')
            || $user->can('orders.detail.summary_table.view')
            || $user->can('orders.detail.summary_table.edit')
            || $user->can('orders.detail.summary.view')
            || $user->can('orders.detail.summary.edit')
        );

        return response()->json([
            'status' => 'ok',
            'data' => [
                'inventory_types' => InventoryType::query()
                    ->orderByRaw("case when data_classification = 'data_bearing' then 0 else 1 end")
                    ->orderBy('sort_order')
                    ->orderBy('name')
                    ->get(),
                'marketplace_pk_statuses' => MarketplacePkStatusOption::query()
                    ->orderBy('sort_order')
                    ->orderBy('name')
                    ->get(),
                'marketplace_listing_statuses' => MarketplaceListingStatusOption::query()
                    ->orderBy('sort_order')
                    ->orderBy('name')
                    ->get(),
                'marketplace_listed_types' => MarketplaceListedTypeOption::query()
                    ->orderBy('sort_order')
                    ->orderBy('name')
                    ->get(),
                'services' => ($canViewSettings || $canUseOrderServices)
                    ? ServiceCatalog::query()->orderBy('sort_order')->orderBy('name')->get()
                    : [],
                'pickup_by' => ($canViewSettings || $canUseOrderPickup)
                    ? PickupByOption::query()->orderBy('sort_order')->orderBy('name')->get()
                    : [],
                'next_steps' => ($canViewSettings || $canUseSummaryTable)
                    ? NextStepOption::query()->orderBy('sort_order')->orderBy('name')->get()
                    : [],
                'industry_types' => $canViewSettings
                    ? IndustryType::query()->orderBy('sort_order')->orderBy('name')->get()
                    : [],
                'account_managers' => ($canViewSettings || $canUseOrderPickup)
                    ? AccountManager::query()->orderBy('sort_order')->orderBy('name')->get()
                    : [],
            ],
        ]);
    }
}
