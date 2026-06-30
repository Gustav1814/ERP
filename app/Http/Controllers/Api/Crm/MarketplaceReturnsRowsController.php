<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class MarketplaceReturnsRowsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if (
            ! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')
        ) {
            return response()->json([
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'per_page' => 25,
                    'total' => 0,
                    'last_page' => 1,
                    'returned_today' => 0,
                    'unique_orders' => 0,
                ],
            ]);
        }

        $search = mb_strtolower(trim((string) $request->input('search', '')));
        $perPage = max(1, min((int) $request->input('per_page', 50), 200));

        $query = DB::table('erp_order_inventory_summary_rows as rows')
            ->leftJoin('erp_orders as orders', 'orders.id', '=', 'rows.erp_order_id')
            ->leftJoin('companies as companies', 'companies.id', '=', 'rows.company_id')
            ->where('rows.returned', 1)
            ->whereIn('rows.source_kind', ['summary_table', 'legacy_summary'])
            ->whereNull('orders.deleted_at')
            ->select([
                'rows.id',
                'rows.erp_order_id',
                'rows.company_id',
                'rows.source_order_id',
                'rows.inventory_type',
                'rows.inventory_number',
                'rows.order_id',
                'rows.device_type',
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
                'rows.cmos_test_result',
                'rows.speaker_test_result',
                'rows.lcd_test_result',
                'rows.keyboard_test_result',
                'rows.touchpad_test_result',
                'rows.wifi_test_result',
                'rows.battery_test_result',
                'rows.webcam_test_result',
                'rows.next_step',
                'rows.returns_next_step',
                'rows.returns_notes',
                'rows.pk_status',
                'rows.pk_date',
                'rows.asin',
                'rows.pk_team_notes',
                'rows.marketplace_pushed_at',
                'rows.marketplace_pushed_by',
                'rows.marketplace_processed_at',
                'rows.marketplace_processed_by',
                'rows.marketplace_shipment_id',
                'rows.marketplace_shipment_date',
                'rows.marketplace_listing_status',
                'rows.marketplace_listed_type',
                'rows.marketplace_listed_at',
                'rows.returned',
                'rows.returned_date',
                'rows.return_count',
                'rows.pulled',
                'orders.source_order_id as order_source_order_id',
                'orders.title as order_title',
                'companies.name as company_name',
            ])
            ->orderByDesc('rows.returned_date')
            ->orderByDesc('rows.id');

        if ($search !== '') {
            $term = '%'.$search.'%';
            $query->where(function ($builder) use ($term) {
                $builder
                    ->where('rows.order_id', 'like', $term)
                    ->orWhere('rows.source_order_id', 'like', $term)
                    ->orWhere('rows.serial_number', 'like', $term)
                    ->orWhere('rows.model_type', 'like', $term)
                    ->orWhere('rows.device_type', 'like', $term)
                    ->orWhere('rows.part_number', 'like', $term)
                    ->orWhere('rows.location', 'like', $term)
                    ->orWhere('rows.pk_status', 'like', $term)
                    ->orWhere('rows.asin', 'like', $term)
                    ->orWhere('rows.marketplace_shipment_id', 'like', $term)
                    ->orWhere('rows.marketplace_listing_status', 'like', $term)
                    ->orWhere('orders.source_order_id', 'like', $term)
                    ->orWhere('orders.title', 'like', $term)
                    ->orWhere('companies.name', 'like', $term);
            });
        }

        $today = now()->toDateString();
        $returnedToday = (clone $query)->whereDate('rows.returned_date', $today)->count();
        $uniqueOrders = (clone $query)->distinct()->count('rows.erp_order_id');

        $paginated = $query->paginate($perPage);
        $items = collect($paginated->items())->map(function ($row) {
            return [
                'id' => (int) $row->id,
                'erp_order_id' => (int) $row->erp_order_id,
                'company_id' => $row->company_id !== null ? (int) $row->company_id : null,
                'company_name' => $row->company_name ?? '',
                'order_source_order_id' => $row->order_source_order_id ?? '',
                'order_title' => $row->order_title ?? '',
                'summary' => [
                    'order_id' => $row->order_id ?? '',
                    'device_type' => $row->device_type ?? '',
                    'serial_number' => $row->serial_number ?? '',
                    'location' => $row->location ?? '',
                    'part_number' => $row->part_number ?? '',
                    'model_type' => $row->model_type ?? '',
                    'processor' => $row->processor ?? '',
                    'gpu' => $row->gpu ?? '',
                    'ram' => $row->ram ?? '',
                    'storage' => $row->storage ?? '',
                    'os' => $row->os ?? '',
                    'battery_health' => $row->battery_health ?? '',
                    'display' => $row->display ?? '',
                    'touch' => $row->touch ?? '',
                    'cosmetic_condition_grade' => $row->cosmetic_condition_grade ?? '',
                    'notes' => $row->notes ?? '',
                    'data_wipe_enabled' => (bool) ($row->data_wipe_enabled ?? false),
                    'data_wipe_calendar' => $row->data_wipe_calendar ?? '',
                    'erasure_method_1' => $row->erasure_method_1 ?? '',
                    'erasure_result_1' => $row->erasure_result_1 ?? '',
                    'hdd_model' => $row->hdd_model ?? '',
                    'hdd_serial_number' => $row->hdd_serial_number ?? '',
                    'secondary_hdd_model' => $row->secondary_hdd_model ?? '',
                    'secondary_hdd_serial_number' => $row->secondary_hdd_serial_number ?? '',
                    'cmos_test_result' => $row->cmos_test_result ?? '',
                    'speaker_test_result' => $row->speaker_test_result ?? '',
                    'lcd_test_result' => $row->lcd_test_result ?? '',
                    'keyboard_test_result' => $row->keyboard_test_result ?? '',
                    'touchpad_test_result' => $row->touchpad_test_result ?? '',
                    'wifi_test_result' => $row->wifi_test_result ?? '',
                    'battery_test_result' => $row->battery_test_result ?? '',
                    'webcam_test_result' => $row->webcam_test_result ?? '',
                    'next_step' => $row->next_step ?? '',
                    'returns_next_step' => $row->returns_next_step ?? '',
                    'returns_notes' => $row->returns_notes ?? '',
                    'pk_status' => $row->pk_status ?? '',
                    'pk_date' => $row->pk_date ?? '',
                    'asin' => $row->asin ?? '',
                    'pk_team_notes' => $row->pk_team_notes ?? '',
                    'marketplace_pushed_at' => $row->marketplace_pushed_at ?? '',
                    'marketplace_pushed_by' => $row->marketplace_pushed_by ?? '',
                    'marketplace_processed_at' => $row->marketplace_processed_at ?? '',
                    'marketplace_processed_by' => $row->marketplace_processed_by ?? '',
                    'marketplace_shipment_id' => $row->marketplace_shipment_id ?? '',
                    'marketplace_shipment_date' => $row->marketplace_shipment_date ?? '',
                    'marketplace_listing_status' => $row->marketplace_listing_status ?? '',
                    'marketplace_listed_type' => $row->marketplace_listed_type ?? '',
                    'marketplace_listed_at' => $row->marketplace_listed_at ?? '',
                    'returned' => (int) ($row->returned ?? 0),
                    'returned_date' => $row->returned_date ?? '',
                    'return_count' => (int) ($row->return_count ?? 0),
                    'pulled' => (int) ($row->pulled ?? 0),
                ],
                'inventory_type' => $row->inventory_type ?? '',
                'inventory_number' => $row->inventory_number ?? '',
            ];
        })->all();

        return response()->json([
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
                'last_page' => $paginated->lastPage(),
                'returned_today' => $returnedToday,
                'unique_orders' => $uniqueOrders,
            ],
        ]);
    }
}
