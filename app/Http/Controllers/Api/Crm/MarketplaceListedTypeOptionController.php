<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\MarketplaceListedTypeOption;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MarketplaceListedTypeOptionController extends Controller
{
    public function index()
    {
        return response()->json([
            'status' => 'ok',
            'data' => MarketplaceListedTypeOption::query()->orderBy('sort_order')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('marketplace_listed_type_options', 'name')->whereNull('deleted_at')],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $item = MarketplaceListedTypeOption::query()->create([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $item], 201);
    }

    public function update(Request $request, MarketplaceListedTypeOption $marketplaceListedTypeOption)
    {
        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:100',
                Rule::unique('marketplace_listed_type_options', 'name')->whereNull('deleted_at')->ignore($marketplaceListedTypeOption->id),
            ],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $marketplaceListedTypeOption->update([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? $marketplaceListedTypeOption->sort_order ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $marketplaceListedTypeOption->fresh()]);
    }

    public function destroy(MarketplaceListedTypeOption $marketplaceListedTypeOption)
    {
        $marketplaceListedTypeOption->delete();

        return response()->json(['status' => 'ok']);
    }
}
