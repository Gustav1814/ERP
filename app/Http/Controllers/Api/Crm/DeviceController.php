<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Support\MarketplaceServiceExclusion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DeviceController extends Controller
{
    /**
     * Paginated listing of all devices with optional device_type filter.
     */
    public function index(Request $request): JsonResponse
    {
        $deviceType = trim((string) $request->input('device_type', ''));
        $dataClassification = trim((string) $request->input('data_classification', ''));
        if (! in_array($dataClassification, ['data_bearing', 'non_data_bearing'], true)) {
            $dataClassification = '';
        }
        $search = mb_strtolower(trim((string) $request->input('search', '')));
        $companyId = $request->filled('company_id') ? (int) $request->input('company_id') : null;
        $perPage = max(1, min((int) $request->input('per_page', 50), 200));
        $query = DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies as companies', 'companies.id', '=', 'rows.company_id')
            ->where('rows.source_kind', 'summary_table')
            ->whereNull('orders.deleted_at');
        MarketplaceServiceExclusion::applyDevicesPageExclusions($query);
        $query
            ->select([
                'rows.id',
                'rows.erp_order_id',
                'rows.company_id',
                'rows.source_order_id',
                'rows.device_type',
                'rows.data_classification',
                DB::raw("'summary_table' as source_section"),
                'rows.serial_number',
                'rows.model_type',
                'rows.part_number',
                'rows.location',
                'rows.processor',
                'rows.gpu',
                'rows.ram',
                'rows.storage',
                'rows.os',
                'rows.battery_health',
                'rows.display',
                'rows.touch',
                'rows.cosmetic_condition_grade',
                'rows.notes',
                'rows.data_wipe_enabled',
                'rows.data_wipe_calendar',
                'rows.erasure_method_1',
                'rows.erasure_result_1',
                'rows.hdd_model',
                'rows.hdd_serial_number',
                'rows.secondary_hdd_model',
                'rows.secondary_hdd_serial_number',
                'rows.next_step',
                'rows.created_at',
                'rows.updated_at',
                'orders.source_order_id as order_source_order_id',
                'orders.title as order_title',
                'orders.status as order_status',
                'companies.name as company_name',
            ])
            ->orderByDesc('rows.erp_order_id')
            ->orderBy('rows.id');

        if ($companyId !== null) {
            $query->where('rows.company_id', $companyId);
        }

        if ($deviceType !== '') {
            $query->where('rows.device_type', $deviceType);
        }

        if ($dataClassification !== '') {
            $query->where('rows.data_classification', $dataClassification);
        }

        if ($search !== '') {
            $term = '%' . $search . '%';
            $query->where(function ($q) use ($term) {
                $q->where('rows.source_order_id', 'like', $term)
                    ->orWhere('rows.device_type', 'like', $term)
                    ->orWhere('rows.serial_number', 'like', $term)
                    ->orWhere('rows.model_type', 'like', $term)
                    ->orWhere('rows.part_number', 'like', $term)
                    ->orWhere('rows.location', 'like', $term)
                    ->orWhere('rows.processor', 'like', $term)
                    ->orWhere('rows.gpu', 'like', $term)
                    ->orWhere('rows.ram', 'like', $term)
                    ->orWhere('rows.storage', 'like', $term)
                    ->orWhere('rows.os', 'like', $term)
                    ->orWhere('rows.battery_health', 'like', $term)
                    ->orWhere('rows.display', 'like', $term)
                    ->orWhere('rows.touch', 'like', $term)
                    ->orWhere('rows.cosmetic_condition_grade', 'like', $term)
                    ->orWhere('rows.notes', 'like', $term)
                    ->orWhere('rows.data_wipe_calendar', 'like', $term)
                    ->orWhere('rows.hdd_model', 'like', $term)
                    ->orWhere('rows.hdd_serial_number', 'like', $term)
                    ->orWhere('rows.secondary_hdd_model', 'like', $term)
                    ->orWhere('rows.secondary_hdd_serial_number', 'like', $term)
                    ->orWhere('rows.next_step', 'like', $term)
                    ->orWhere('companies.name', 'like', $term)
                    ->orWhere('orders.source_order_id', 'like', $term)
                    ->orWhere('orders.title', 'like', $term);
            });
        }

        if ($request->boolean('type_counts')) {
            $counts = (clone $query)
                ->reorder()
                ->select([
                    'rows.device_type',
                    DB::raw('COUNT(*) as device_count'),
                ])
                ->whereNotNull('rows.device_type')
                ->whereRaw("TRIM(rows.device_type) <> ''")
                ->groupBy('rows.device_type')
                ->orderBy('rows.device_type')
                ->get()
                ->map(fn ($row) => [
                    'name' => $row->device_type,
                    'count' => (int) $row->device_count,
                ])
                ->values()
                ->all();

            return response()->json(['data' => $counts]);
        }

        $paginated = $query->paginate($perPage);
        $items = collect($paginated->items())->map(function ($row) {
            return [
                'id' => $row->id,
                'erp_order_id' => $row->erp_order_id,
                'company_id' => $row->company_id,
                'source_order_id' => $row->source_order_id,
                'device_type' => $row->device_type,
                'data_classification' => $row->data_classification,
                'source_section' => $row->source_section,
                'serial_number' => $row->serial_number,
                'model_type' => $row->model_type,
                'part_number' => $row->part_number,
                'location' => $row->location,
                'processor' => $row->processor,
                'gpu' => $row->gpu,
                'ram' => $row->ram,
                'storage' => $row->storage,
                'os' => $row->os,
                'battery_health' => $row->battery_health,
                'display' => $row->display,
                'touch' => $row->touch,
                'cosmetic_condition_grade' => $row->cosmetic_condition_grade,
                'notes' => $row->notes,
                'data_wipe_enabled' => (bool) $row->data_wipe_enabled,
                'data_wipe_calendar' => $row->data_wipe_calendar,
                'erasure_method_1' => $row->erasure_method_1,
                'erasure_result_1' => $row->erasure_result_1,
                'hdd_model' => $row->hdd_model,
                'hdd_serial_number' => $row->hdd_serial_number,
                'secondary_hdd_model' => $row->secondary_hdd_model,
                'secondary_hdd_serial_number' => $row->secondary_hdd_serial_number,
                'next_step' => $row->next_step,
                'created_at' => $row->created_at,
                'updated_at' => $row->updated_at,
                'order' => [
                    'id' => $row->erp_order_id,
                    'source_order_id' => $row->order_source_order_id,
                    'title' => $row->order_title,
                    'status' => $row->order_status,
                ],
                'company' => [
                    'id' => $row->company_id,
                    'name' => $row->company_name,
                ],
            ];
        })->all();

        return response()->json([
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'per_page'     => $paginated->perPage(),
                'total'        => $paginated->total(),
                'last_page'    => $paginated->lastPage(),
            ],
        ]);
    }
}
