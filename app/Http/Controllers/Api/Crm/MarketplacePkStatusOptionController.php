<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\MarketplacePkStatusOption;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MarketplacePkStatusOptionController extends Controller
{
    public function index()
    {
        return response()->json([
            'status' => 'ok',
            'data' => MarketplacePkStatusOption::query()->orderBy('sort_order')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('marketplace_pk_status_options', 'name')->whereNull('deleted_at')],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $item = MarketplacePkStatusOption::query()->create([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $item], 201);
    }

    public function update(Request $request, MarketplacePkStatusOption $marketplacePkStatusOption)
    {
        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:100',
                Rule::unique('marketplace_pk_status_options', 'name')->whereNull('deleted_at')->ignore($marketplacePkStatusOption->id),
            ],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $marketplacePkStatusOption->update([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? $marketplacePkStatusOption->sort_order ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $marketplacePkStatusOption->fresh()]);
    }

    public function destroy(MarketplacePkStatusOption $marketplacePkStatusOption)
    {
        $marketplacePkStatusOption->delete();

        return response()->json(['status' => 'ok']);
    }
}
