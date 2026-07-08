<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Services\Crm\ReportQueryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReportQueryController extends Controller
{
    public function query(Request $request, ReportQueryService $reports): JsonResponse
    {
        $validated = $request->validate([
            'dataset' => ['required', Rule::in(['orders', 'devices', 'rough_inventory'])],
            'view' => ['nullable', Rule::in(['order', 'equipment_type'])],
            'filters' => ['nullable', 'array'],
            'filters.*.fieldId' => ['required_with:filters', 'string', 'max:80'],
            'filters.*.operator' => ['required_with:filters', 'string', 'max:40'],
            'filters.*.value' => ['nullable', 'string', 'max:500'],
        ]);

        $filters = array_map(function (array $filter) use ($validated): array {
            return [
                'dataset' => (string) $validated['dataset'],
                'fieldId' => (string) ($filter['fieldId'] ?? ''),
                'operator' => (string) ($filter['operator'] ?? 'equals'),
                'value' => (string) ($filter['value'] ?? ''),
            ];
        }, $validated['filters'] ?? []);

        $result = $reports->query(
            (string) $validated['dataset'],
            $filters,
            (string) ($validated['view'] ?? 'equipment_type'),
        );

        return response()->json(['data' => $result]);
    }

    public function filterOptions(Request $request, ReportQueryService $reports): JsonResponse
    {
        $validated = $request->validate([
            'dataset' => ['required', Rule::in(['orders', 'devices', 'rough_inventory'])],
            'view' => ['nullable', Rule::in(['order', 'equipment_type'])],
            'fieldId' => ['required', 'string', 'max:80'],
            'filters' => ['nullable', 'array'],
            'filters.*.fieldId' => ['required_with:filters', 'string', 'max:80'],
            'filters.*.operator' => ['required_with:filters', 'string', 'max:40'],
            'filters.*.value' => ['nullable', 'string', 'max:500'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:500'],
        ]);

        $filters = array_map(function (array $filter) use ($validated): array {
            return [
                'dataset' => (string) $validated['dataset'],
                'fieldId' => (string) ($filter['fieldId'] ?? ''),
                'operator' => (string) ($filter['operator'] ?? 'equals'),
                'value' => (string) ($filter['value'] ?? ''),
            ];
        }, $validated['filters'] ?? []);

        $options = $reports->filterOptions(
            (string) $validated['dataset'],
            (string) $validated['fieldId'],
            $filters,
            (int) ($validated['limit'] ?? 200),
            (string) ($validated['view'] ?? 'equipment_type'),
        );

        return response()->json(['data' => ['options' => $options]]);
    }
}
