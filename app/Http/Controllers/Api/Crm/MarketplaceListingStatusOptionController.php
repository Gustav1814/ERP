<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\MarketplaceListingStatusOption;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MarketplaceListingStatusOptionController extends Controller
{
    public function index()
    {
        return response()->json([
            'status' => 'ok',
            'data' => MarketplaceListingStatusOption::query()->orderBy('sort_order')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('marketplace_listing_status_options', 'name')->whereNull('deleted_at')],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $item = MarketplaceListingStatusOption::query()->create([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $item], 201);
    }

    public function update(Request $request, MarketplaceListingStatusOption $marketplaceListingStatusOption)
    {
        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:100',
                Rule::unique('marketplace_listing_status_options', 'name')->whereNull('deleted_at')->ignore($marketplaceListingStatusOption->id),
            ],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $marketplaceListingStatusOption->update([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? $marketplaceListingStatusOption->sort_order ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $marketplaceListingStatusOption->fresh()]);
    }

    public function destroy(MarketplaceListingStatusOption $marketplaceListingStatusOption)
    {
        $marketplaceListingStatusOption->delete();

        return response()->json(['status' => 'ok']);
    }
}
