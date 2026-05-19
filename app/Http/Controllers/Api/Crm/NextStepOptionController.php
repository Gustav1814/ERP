<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\NextStepOption;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NextStepOptionController extends Controller
{
    public function index()
    {
        return response()->json([
            'status' => 'ok',
            'data' => NextStepOption::query()->orderBy('sort_order')->orderBy('name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('next_step_options', 'name')->whereNull('deleted_at')],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $item = NextStepOption::query()->create([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $item], 201);
    }

    public function update(Request $request, NextStepOption $nextStepOption)
    {
        $data = $request->validate([
            'name' => [
                'required',
                'string',
                'max:120',
                Rule::unique('next_step_options', 'name')->whereNull('deleted_at')->ignore($nextStepOption->id),
            ],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        $nextStepOption->update([
            'name' => trim((string) $data['name']),
            'sort_order' => (int) ($data['sort_order'] ?? $nextStepOption->sort_order ?? 0),
        ]);

        return response()->json(['status' => 'ok', 'data' => $nextStepOption->fresh()]);
    }

    public function destroy(NextStepOption $nextStepOption)
    {
        $nextStepOption->delete();

        return response()->json(['status' => 'ok']);
    }
}
