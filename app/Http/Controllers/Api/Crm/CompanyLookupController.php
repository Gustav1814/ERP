<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Crm\Company;
use App\Models\Crm\CompanyAddress;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use App\Services\ActivityLogger;
use App\Services\Crm\OrderSectionActivityLogger;
use App\Services\Crm\CompanyAccountManagerSyncService;
use App\Services\Crm\OrderRelationalPayloadService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class CompanyLookupController extends Controller
{
    public function search(Request $request)
    {
        $request->validate([
            'email' => ['nullable', 'string', 'max:150'],
            'phone' => ['nullable', 'string', 'max:50'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        if (! $request->filled('email') && ! $request->filled('phone') && ! $request->filled('company_name')) {
            return response()->json([
                'status' => 'error',
                'message' => 'email, phone, or company_name is required.',
            ], 422);
        }

        $query = Company::query()->with(['addresses' => fn ($q) => $q->where('kind', 'billing')]);

        if ($request->filled('email')) {
            $query->where('primary_email', $request->string('email')->toString());
        }
        if ($request->filled('phone')) {
            $query->where('primary_phone', 'like', '%'.$request->string('phone')->toString().'%');
        }
        if ($request->filled('company_name')) {
            $query->where('name', 'like', '%'.$request->string('company_name')->toString().'%');
        }

        $matches = $query->limit((int) $request->input('limit', 10))->get()->map(function (Company $company) {
            $billing = $company->addresses->first();
            $summary = $billing
                ? trim(sprintf('%s, %s, %s %s', $billing->line1, $billing->city, $billing->state, $billing->zip), ', ')
                : null;
            return [
                'id' => $company->id,
                'name' => $company->name,
                'primary_email' => $company->primary_email,
                'primary_phone' => $company->primary_phone,
                'billing_address_summary' => $summary,
            ];
        });

        return response()->json(['status' => 'ok', 'matches' => $matches]);
    }

    /**
     * Lightweight id/name list of all companies for select inputs (e.g. create-order modal).
     * Avoids loading full company + orders payloads just to populate a dropdown.
     */
    public function options()
    {
        $companies = Company::query()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get()
            ->map(fn (Company $company) => [
                'id' => $company->id,
                'name' => $company->name,
            ]);

        return response()->json(['data' => $companies]);
    }

    public function index(Request $request)
    {
        $summaryOnly = $request->boolean('summary');
        $listMode = $request->input('mode') === 'list';

        $relations = $summaryOnly
            ? ['addresses', 'orders', 'users']
            : ['addresses', 'orders.detailRows', 'users.pickupAddresses'];
        $query = Company::query()
            ->with($relations)
            ->latest('id');

        if ($request->boolean('all')) {
            $companies = $this->prepareCompaniesForResponse($query->get(), $summaryOnly, $listMode);
            $total = $companies->count();

            return response()->json([
                'data' => $companies,
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => $total,
                    'total' => $total,
                ],
            ]);
        }

        $page = max(1, (int) ($request->input('page', 1) ?? 1));
        $perPage = min(max((int) ($request->input('per_page', 10) ?? 10), 1), 500);

        $paginator = $query->paginate($perPage, ['*'], 'page', $page);
        $companies = $this->prepareCompaniesForResponse(collect($paginator->items()), $summaryOnly, $listMode);

        return response()->json([
            'data' => $companies,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    private function prepareCompaniesForResponse(Collection $companies, bool $summaryOnly, bool $listMode = false): Collection
    {
        if (! $summaryOnly) {
            foreach ($companies as $company) {
                OrderRelationalPayloadService::hydrateOrders($company->orders);
            }

            return $companies;
        }

        if ($listMode) {
            $this->hydrateListModeOrderSummaries($companies);

            return $companies;
        }

        $this->hydrateCompactOrderSummaries($companies);

        foreach ($companies as $company) {
            foreach ($company->orders as $order) {
                $payload = (array) ($order->crm_payload_json ?? []);
                $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
                $summaryFields = [
                    'device_type',
                    'order_id',
                    'serial_number',
                    'location',
                    'part_number',
                    'model_type',
                    'processor',
                    'gpu',
                    'ram',
                    'storage',
                    'os',
                    'battery_health',
                    'display',
                    'touch',
                    'cosmetic_condition_grade',
                    'data_wipe_enabled',
                    'data_wipe_calendar',
                    'erasure_method_1',
                    'erasure_result_1',
                    'hdd_model',
                    'hdd_serial_number',
                    'secondary_hdd_model',
                    'secondary_hdd_serial_number',
                    'cmos_test_result',
                    'speaker_test_result',
                    'lcd_test_result',
                    'keyboard_test_result',
                    'touchpad_test_result',
                    'wifi_test_result',
                    'battery_test_result',
                    'webcam_test_result',
                    'next_step',
                    'notes',
                    'marketplace_pushed_at',
                    'marketplace_pushed_by',
                    'marketplace_processed_at',
                    'marketplace_shipment_id',
                    'marketplace_shipment_date',
                    'marketplace_listing_status',
                    'marketplace_listed_type',
                    'marketplace_listed_at',
                    'pulled',
                    'returned',
                    'returned_date',
                    'return_count',
                    'pk_status',
                    'pk_date',
                    'asin',
                    'pk_team_notes',
                ];
                $devices = collect((array) ($inventoryDetail['devices'] ?? []))
                    ->filter(fn ($device) => is_array($device))
                    ->map(function (array $device) use ($summaryFields) {
                        $compact = [
                            'id' => $device['id'] ?? null,
                            'inventory_type' => $device['inventory_type'] ?? null,
                            'inventory_number' => $device['inventory_number'] ?? null,
                        ];

                        $summaries = $device['summaries'] ?? null;
                        if (is_array($summaries) && $summaries !== []) {
                            $compact['summaries'] = collect($summaries)
                                ->filter(fn ($summary) => is_array($summary))
                                ->map(fn (array $summary) => collect($summary)->only($summaryFields)->all())
                                ->values()
                                ->all();
                        } else {
                            $compact['summary'] = collect((array) ($device['summary'] ?? []))
                                ->only($summaryFields)
                                ->all();
                        }

                        return $compact;
                    })
                    ->values()
                    ->all();

                $compactInventoryDetail = collect($inventoryDetail)->only([
                    'delivered_date',
                    'delivery_date',
                    'rough_summary',
                    'simple_summary',
                    'summary_layout',
                    'summary_table_lock',
                ])->all();
                $summary = (array) ($inventoryDetail['summary'] ?? []);
                if (array_key_exists('device_type', $summary)) {
                    $compactInventoryDetail['summary'] = [
                        'device_type' => $summary['device_type'],
                    ];
                }
                $compactInventoryDetail['devices'] = $devices;

                $order->setAttribute('crm_payload_json', array_filter([
                    'manual' => $payload['manual'] ?? null,
                    'order' => $payload['order'] ?? null,
                    'services' => $payload['services'] ?? null,
                    'lead' => $payload['lead'] ?? null,
                    'inventory_detail' => $compactInventoryDetail,
                    'current_status_activity' => $payload['current_status_activity'] ?? null,
                ], fn ($value) => $value !== null));
                $order->setAttribute('list_summary_only', true);
            }
        }

        return $companies;
    }

    private function hydrateCompactOrderSummaries(Collection $companies): void
    {
        $orders = $companies
            ->flatMap(fn ($company) => $company->orders ?? collect())
            ->filter(fn ($order) => $order instanceof ErpOrder)
            ->values();
        $orderIds = $orders->pluck('id')->filter()->map(fn ($id) => (int) $id)->values();

        if ($orderIds->isEmpty()) {
            return;
        }

        $flatByOrder = DB::table('erp_order_flat_payloads')
            ->whereIn('erp_order_id', $orderIds)
            ->get()
            ->keyBy('erp_order_id');
        $manualDetailsByOrder = DB::table('erp_order_manual_details')
            ->whereIn('erp_order_id', $orderIds)
            ->get()
            ->keyBy('erp_order_id');
        $manualServicesByOrder = DB::table('erp_order_manual_services')
            ->whereIn('erp_order_id', $orderIds)
            ->orderBy('position')
            ->get()
            ->groupBy('erp_order_id');
        $inventoryByOrder = DB::table('erp_order_inventory_details')
            ->whereIn('erp_order_id', $orderIds)
            ->get()
            ->keyBy('erp_order_id');
        $summaryRowsByOrder = DB::table('erp_order_inventory_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->select([
                'id', 'erp_order_id', 'row_index', 'source_kind',
                'device_type', 'order_id', 'serial_number', 'inventory_type', 'inventory_number',
                'location', 'part_number', 'model_type', 'processor', 'gpu', 'ram', 'storage',
                'os', 'display', 'touch', 'cosmetic_condition_grade',
                'data_wipe_enabled', 'data_wipe_calendar',
                'erasure_method_1', 'erasure_result_1',
                'next_step', 'notes',
                'marketplace_pushed_at', 'marketplace_pushed_by',
                'marketplace_processed_at', 'marketplace_shipment_id', 'marketplace_shipment_date',
                'marketplace_listing_status', 'marketplace_listed_type', 'marketplace_listed_at',
                'pulled', 'returned', 'returned_date', 'return_count',
                'pk_status', 'pk_date', 'asin', 'pk_team_notes',
            ])
            ->orderBy('row_index')
            ->get()
            ->groupBy('erp_order_id');
        $simpleRowsByOrder = DB::table('erp_order_simple_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->orderBy('row_index')
            ->get()
            ->groupBy('erp_order_id');
        $roughRowsByOrder = DB::table('erp_order_rough_summary_lines')
            ->whereIn('erp_order_id', $orderIds)
            ->orderBy('line_index')
            ->get()
            ->groupBy('erp_order_id');
        $statusRowsByOrder = DB::table('erp_order_status_tracks')
            ->whereIn('erp_order_id', $orderIds)
            ->orderBy('track')
            ->get()
            ->groupBy('erp_order_id');

        foreach ($orders as $order) {
            $orderId = (int) $order->id;
            $flat = $flatByOrder->get($orderId);
            $manualDetail = $manualDetailsByOrder->get($orderId);
            $manualServices = $manualServicesByOrder->get($orderId, collect())->groupBy('service_type');
            $inventory = $inventoryByOrder->get($orderId);
            $summaryRows = $summaryRowsByOrder->get($orderId, collect());
            $simpleRows = $simpleRowsByOrder->get($orderId, collect());
            $roughRows = $roughRowsByOrder->get($orderId, collect());
            $statusRows = $statusRowsByOrder->get($orderId, collect());

            $services = self::linesFromText($flat?->manual_services_text)
                ?: $manualServices->get('service', collect())->pluck('service_name')->values()->all();
            $serializationServices = self::linesFromText($flat?->manual_serialization_services_text)
                ?: $manualServices->get('serialization_service', collect())->pluck('service_name')->values()->all();

            $lockedAt = trim((string) ($manualDetail?->services_selection_locked_at ?? $flat?->manual_services_selection_locked_at ?? ''));
            $lockedBy = self::auditRecord(
                $manualDetail?->services_selection_locked_by_id ?? $flat?->manual_services_selection_locked_by_id ?? null,
                $manualDetail?->services_selection_locked_by_name ?? $flat?->manual_services_selection_locked_by_name ?? null,
                $manualDetail?->services_selection_locked_by_email ?? $flat?->manual_services_selection_locked_by_email ?? null,
            );
            $manual = [
                'summary' => $flat?->manual_summary ?? $manualDetail?->summary ?? '',
                'notes' => $flat?->manual_notes ?? $manualDetail?->notes ?? '',
                'services' => $services,
                'serialization_services' => $serializationServices,
            ];
            if ($flat?->manual_services_selection_updated_at) {
                $manual['services_selection_updated_at'] = $flat->manual_services_selection_updated_at;
                $manual['services_selection_updated_by'] = self::auditRecord(
                    $flat->manual_services_selection_updated_by_id,
                    $flat->manual_services_selection_updated_by_name,
                    $flat->manual_services_selection_updated_by_email,
                );
            }
            if ($lockedAt !== '' || (bool) ($manualDetail?->services_selection_locked ?? false) || (bool) ($flat?->manual_services_selection_locked ?? false)) {
                $manual['services_selection_locked'] = true;
                $manual['services_selection_locked_at'] = $lockedAt;
                $manual['services_selection_locked_by'] = $lockedBy;
                $manual['services_selection_lock'] = [
                    'locked_at' => $lockedAt,
                    'locked_by' => $lockedBy,
                ];
            }

            $devices = $summaryRows
                ->filter(fn ($row) => $row->source_kind === 'summary_table')
                ->map(fn ($row) => [
                    'id' => $row->id,
                    'inventory_type' => $row->inventory_type,
                    'inventory_number' => $row->inventory_number,
                    'summary' => self::summaryRowPayload($row),
                ])
                ->values()
                ->all();
            $legacySummary = $summaryRows->firstWhere('source_kind', 'legacy_summary');
            $firstSummary = $devices !== []
                ? (array) ($devices[0]['summary'] ?? [])
                : ($legacySummary ? self::summaryRowPayload($legacySummary) : []);
            $roughLines = $roughRows
                ->map(fn ($row) => [
                    'device_type' => $row->device_type,
                    'count' => $row->count,
                    'weight_lbs' => $row->weight_lbs,
                    'weight_mode' => $row->weight_mode,
                ])
                ->values()
                ->all();
            $roughWeightMode = trim((string) ($inventory?->rough_summary_weight_mode ?? ''));
            if ($roughWeightMode === '' && $roughLines !== []) {
                $roughWeightMode = trim((string) ($roughLines[0]['weight_mode'] ?? ''));
            }

            $roughSummary = [
                'weight_mode' => $roughWeightMode !== '' ? $roughWeightMode : 'settings',
                'lines' => $roughLines,
            ];
            if ($inventory?->rough_summary_locked_at) {
                $roughSummary['locked_at'] = $inventory->rough_summary_locked_at;
                $roughSummary['locked_by'] = self::auditRecord(
                    $inventory->rough_summary_locked_by_id,
                    $inventory->rough_summary_locked_by_name,
                    $inventory->rough_summary_locked_by_email,
                );
            }

            $summaryTableLock = [];
            if ($inventory?->summary_table_locked_at) {
                $summaryTableLock = [
                    'locked_at' => $inventory->summary_table_locked_at,
                    'locked_by' => self::auditRecord(
                        $inventory->summary_table_locked_by_id,
                        $inventory->summary_table_locked_by_name,
                        $inventory->summary_table_locked_by_email,
                    ),
                ];
            }

            $currentStatuses = $statusRows
                ->mapWithKeys(fn ($row) => [(string) $row->track => $row->status])
                ->filter(fn ($status) => $status !== null && $status !== '')
                ->all();
            $currentStatusActivity = $statusRows
                ->mapWithKeys(fn ($row) => [
                    (string) $row->track => [
                        'status' => $row->status,
                        'updated_at' => $row->updated_at_from_payload,
                        'updated_by' => self::auditRecord(
                            $row->updated_by_id,
                            $row->updated_by_name,
                            $row->updated_by_email,
                        ),
                    ],
                ])
                ->all();

            $order->setAttribute('crm_payload_json', [
                'manual' => $manual,
                'order' => [
                    'title' => $flat?->order_title ?? $order->title,
                    'status' => $flat?->order_status ?? (string) ($order->status ?? ''),
                    'quantity' => $flat?->order_quantity ?? $order->quantity,
                    'type_of_equipment' => $flat?->order_type_of_equipment ?? $order->type_of_equipment,
                ],
                'inventory_detail' => [
                    'delivered_date' => $inventory?->delivered_date,
                    'delivery_date' => $inventory?->delivery_date,
                    'rough_summary' => $roughSummary,
                    'simple_summary' => $simpleRows
                        ->map(fn ($row) => [
                            'order_number' => $row->order_number,
                            'device_type' => $row->device_type,
                            'count' => $row->count,
                            'weight_lbs' => $row->weight_lbs,
                        ])
                        ->values()
                        ->all(),
                    'summary_layout' => $inventory?->summary_layout ?? '',
                    'summary_table_lock' => $summaryTableLock,
                    'summary' => ['device_type' => $firstSummary['device_type'] ?? null],
                    'devices' => $devices,
                ],
                'current_status_activity' => $currentStatusActivity,
            ]);
            $order->setAttribute('pickup_photos_json', []);
            $order->setAttribute('attachments_json', []);
            if ($currentStatuses !== []) {
                $order->setAttribute('current_statuses', $currentStatuses);
                $order->setAttribute('statuses', array_values(array_filter(array_unique($currentStatuses))));
            }
        }
    }

    /**
     * Ultra-lightweight hydration for list views (orders table, companies table).
     * Only fetches: services, statuses, device counts, marketplace metrics.
     * Skips full summary row content (serial numbers, test results, etc.)
     */
    private function hydrateListModeOrderSummaries(Collection $companies): void
    {
        $orders = $companies
            ->flatMap(fn ($company) => $company->orders ?? collect())
            ->filter(fn ($order) => $order instanceof ErpOrder)
            ->values();
        $orderIds = $orders->pluck('id')->filter()->map(fn ($id) => (int) $id)->values();

        if ($orderIds->isEmpty()) {
            return;
        }

        $flatByOrder = DB::table('erp_order_flat_payloads')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'manual_services_text', 'manual_serialization_services_text',
                'manual_services_selection_locked', 'manual_services_selection_locked_at',
                'manual_services_selection_locked_by_id', 'manual_services_selection_locked_by_name',
                'manual_services_selection_locked_by_email',
                'manual_services_selection_updated_at', 'manual_services_selection_updated_by_id',
                'manual_services_selection_updated_by_name', 'manual_services_selection_updated_by_email',
                'order_title', 'order_status', 'order_quantity', 'order_type_of_equipment'])
            ->get()
            ->keyBy('erp_order_id');
        $manualServicesByOrder = DB::table('erp_order_manual_services')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'service_type', 'service_name', 'position'])
            ->orderBy('position')
            ->get()
            ->groupBy('erp_order_id');
        $statusRowsByOrder = DB::table('erp_order_status_tracks')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'track', 'status', 'updated_at_from_payload',
                'updated_by_id', 'updated_by_name', 'updated_by_email'])
            ->orderBy('track')
            ->get()
            ->groupBy('erp_order_id');

        // Only fetch marketplace-relevant columns and device counts from summary rows
        $summaryMetrics = DB::table('erp_order_inventory_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->select(['erp_order_id', 'source_kind', 'inventory_type',
                'marketplace_pushed_at', 'marketplace_processed_at', 'pk_status',
                'marketplace_listing_status', 'marketplace_listed_type',
                'pulled', 'returned'])
            ->get()
            ->groupBy('erp_order_id');
        $inventoryByOrder = DB::table('erp_order_inventory_details')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'delivered_date', 'delivery_date', 'summary_layout', 'rough_summary_weight_mode'])
            ->get()
            ->keyBy('erp_order_id');
        $simpleRowsByOrder = DB::table('erp_order_simple_summary_rows')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'order_number', 'device_type', 'count', 'weight_lbs', 'row_index'])
            ->orderBy('row_index')
            ->get()
            ->groupBy('erp_order_id');
        $roughRowsByOrder = DB::table('erp_order_rough_summary_lines')
            ->whereIn('erp_order_id', $orderIds)
            ->select(['erp_order_id', 'device_type', 'count', 'weight_lbs', 'weight_mode', 'line_index'])
            ->orderBy('line_index')
            ->get()
            ->groupBy('erp_order_id');

        foreach ($orders as $order) {
            $orderId = (int) $order->id;
            $flat = $flatByOrder->get($orderId);
            $manualServices = $manualServicesByOrder->get($orderId, collect())->groupBy('service_type');
            $statusRows = $statusRowsByOrder->get($orderId, collect());
            $summaryRows = $summaryMetrics->get($orderId, collect());
            $inventory = $inventoryByOrder->get($orderId);
            $simpleRows = $simpleRowsByOrder->get($orderId, collect());
            $roughRows = $roughRowsByOrder->get($orderId, collect());

            $services = self::linesFromText($flat?->manual_services_text)
                ?: $manualServices->get('service', collect())->pluck('service_name')->values()->all();
            $serializationServices = self::linesFromText($flat?->manual_serialization_services_text)
                ?: $manualServices->get('serialization_service', collect())->pluck('service_name')->values()->all();

            $lockedAt = trim((string) ($flat?->manual_services_selection_locked_at ?? ''));
            $manual = [
                'services' => $services,
                'serialization_services' => $serializationServices,
            ];
            if ((bool) ($flat?->manual_services_selection_locked ?? false)) {
                $manual['services_selection_locked'] = true;
                $manual['services_selection_locked_at'] = $lockedAt;
                $manual['services_selection_locked_by'] = self::auditRecord(
                    $flat->manual_services_selection_locked_by_id,
                    $flat->manual_services_selection_locked_by_name,
                    $flat->manual_services_selection_locked_by_email,
                );
            }
            if ($flat?->manual_services_selection_updated_at) {
                $manual['services_selection_updated_at'] = $flat->manual_services_selection_updated_at;
                $manual['services_selection_updated_by'] = self::auditRecord(
                    $flat->manual_services_selection_updated_by_id,
                    $flat->manual_services_selection_updated_by_name,
                    $flat->manual_services_selection_updated_by_email,
                );
            }

            // Build minimal devices array with only marketplace status fields
            $deviceCount = 0;
            $devices = $summaryRows
                ->filter(fn ($row) => $row->source_kind === 'summary_table')
                ->map(function ($row) use (&$deviceCount) {
                    $deviceCount++;
                    return [
                        'id' => $deviceCount,
                        'inventory_type' => $row->inventory_type ?? '',
                        'summary' => [
                            'marketplace_pushed_at' => $row->marketplace_pushed_at ?? '',
                            'marketplace_processed_at' => $row->marketplace_processed_at ?? '',
                            'pk_status' => $row->pk_status ?? '',
                            'marketplace_listing_status' => $row->marketplace_listing_status ?? '',
                            'marketplace_listed_type' => $row->marketplace_listed_type ?? '',
                            'pulled' => (int) ($row->pulled ?? 0),
                            'returned' => (int) ($row->returned ?? 0),
                            'return_count' => (int) ($row->return_count ?? 0),
                        ],
                    ];
                })
                ->values()
                ->all();

            $roughLines = $roughRows
                ->map(fn ($row) => [
                    'device_type' => $row->device_type,
                    'count' => $row->count,
                    'weight_lbs' => $row->weight_lbs,
                    'weight_mode' => $row->weight_mode,
                ])
                ->values()
                ->all();
            $roughWeightMode = trim((string) ($inventory?->rough_summary_weight_mode ?? ''));
            $roughSummary = $roughLines !== [] ? [
                'weight_mode' => $roughWeightMode !== '' ? $roughWeightMode : 'settings',
                'lines' => $roughLines,
            ] : [];
            $simpleSummary = $simpleRows
                ->map(fn ($row) => [
                    'order_number' => $row->order_number,
                    'device_type' => $row->device_type,
                    'count' => $row->count,
                    'weight_lbs' => $row->weight_lbs,
                ])
                ->values()
                ->all();

            $currentStatuses = $statusRows
                ->mapWithKeys(fn ($row) => [(string) $row->track => $row->status])
                ->filter(fn ($status) => $status !== null && $status !== '')
                ->all();
            $currentStatusActivity = $statusRows
                ->mapWithKeys(fn ($row) => [
                    (string) $row->track => [
                        'status' => $row->status,
                        'updated_at' => $row->updated_at_from_payload,
                        'updated_by' => self::auditRecord(
                            $row->updated_by_id,
                            $row->updated_by_name,
                            $row->updated_by_email,
                        ),
                    ],
                ])
                ->all();

            $order->setAttribute('crm_payload_json', [
                'manual' => $manual,
                'order' => [
                    'title' => $flat?->order_title ?? $order->title,
                    'status' => $flat?->order_status ?? (string) ($order->status ?? ''),
                    'quantity' => $flat?->order_quantity ?? $order->quantity,
                    'type_of_equipment' => $flat?->order_type_of_equipment ?? $order->type_of_equipment,
                ],
                'inventory_detail' => [
                    'delivered_date' => $inventory?->delivered_date,
                    'delivery_date' => $inventory?->delivery_date,
                    'summary_layout' => $inventory?->summary_layout ?? '',
                    'rough_summary' => $roughSummary,
                    'simple_summary' => $simpleSummary,
                    'devices' => $devices,
                ],
                'current_status_activity' => $currentStatusActivity,
            ]);
            $order->setAttribute('pickup_photos_json', []);
            $order->setAttribute('attachments_json', []);
            $order->setAttribute('list_summary_only', true);
            if ($currentStatuses !== []) {
                $order->setAttribute('current_statuses', $currentStatuses);
                $order->setAttribute('statuses', array_values(array_filter(array_unique($currentStatuses))));
            }
        }
    }

    private static function summaryRowPayload(object $row): array
    {
        return [
            'device_type' => $row->device_type ?? '',
            'order_id' => $row->order_id ?? '',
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
            'created_at' => self::timestampString($row->created_at ?? null),
            'notes' => $row->notes ?? '',
            'marketplace_pushed_at' => $row->marketplace_pushed_at ?? '',
            'marketplace_pushed_by' => $row->marketplace_pushed_by ?? '',
            'marketplace_processed_at' => $row->marketplace_processed_at ?? '',
            'marketplace_shipment_id' => $row->marketplace_shipment_id ?? '',
            'marketplace_shipment_date' => $row->marketplace_shipment_date ?? '',
            'marketplace_listing_status' => $row->marketplace_listing_status ?? '',
            'marketplace_listed_type' => $row->marketplace_listed_type ?? '',
            'marketplace_listed_at' => $row->marketplace_listed_at ?? '',
            'pulled' => (int) ($row->pulled ?? 0),
            'returned' => (int) ($row->returned ?? 0),
            'returned_date' => $row->returned_date ?? '',
            'return_count' => (int) ($row->return_count ?? 0),
            'pk_status' => $row->pk_status ?? '',
            'pk_date' => $row->pk_date ?? '',
            'asin' => $row->asin ?? '',
            'pk_team_notes' => $row->pk_team_notes ?? '',
        ];
    }

    private static function linesFromText(?string $text): array
    {
        $text = trim((string) $text);
        if ($text === '') {
            return [];
        }

        return collect(preg_split('/\r\n|\r|\n/', $text) ?: [])
            ->map(fn ($line) => trim((string) $line))
            ->filter()
            ->values()
            ->all();
    }

    private static function auditRecord(mixed $id, mixed $name, mixed $email): array
    {
        return [
            'id' => is_numeric($id) ? (int) $id : null,
            'name' => $name,
            'email' => $email,
        ];
    }

    public function destroy(Company $company)
    {
        $company->orders()->delete();
        $company->delete();

        return response()->json(['status' => 'ok']);
    }

    public function update(Request $request, Company $company)
    {
        $user = $request->user();
        $contactEditorOnly = $user
            && ! $user->can('companies.edit')
            && $user->can('orders.detail.contact.edit');

        if ($contactEditorOnly) {
            return $this->updateContactOnly($request, $company);
        }

        $pickupAddressEditorOnly = $user
            && ! $user->can('companies.edit')
            && $user->can('orders.detail.pickup.edit');

        if ($pickupAddressEditorOnly) {
            return $this->updatePickupAddressesOnly($request, $company);
        }

        $before = [
            'name' => (string) ($company->name ?? ''),
            'primary_contact_name' => (string) ($company->primary_contact_name ?? ''),
            'primary_email' => (string) ($company->primary_email ?? ''),
            'primary_phone' => (string) ($company->primary_phone ?? ''),
            'primary_contact_user_id' => (int) ($company->primary_contact_user_id ?? 0),
            'project_manager' => (string) ($company->project_manager ?? ''),
            'customer_type' => (string) ($company->customer_type ?? ''),
            'lead_channel' => (string) ($company->lead_channel ?? ''),
            'hear_about_us' => (string) ($company->hear_about_us ?? ''),
            'is_new' => (bool) ($company->is_new ?? false),
        ];

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'primary_contact_user_id' => ['nullable', 'integer', 'min:1', 'exists:company_users,id'],
            'primary_contact_name' => ['nullable', 'string', 'max:150'],
            'project_manager' => ['nullable', 'string', 'max:150'],
            'primary_email' => ['nullable', 'email', 'max:150'],
            'primary_phone' => ['nullable', 'string', 'max:50'],
            'is_new' => ['nullable', 'boolean'],
            'customer_type' => ['nullable', 'string', 'max:50'],
            'lead_channel' => ['nullable', 'string', 'max:50'],
            'hear_about_us' => ['nullable', 'string', 'max:100'],
            'addresses' => ['nullable', 'array'],
            'addresses.billing' => ['nullable', 'array'],
            'addresses.billing.line1' => ['nullable', 'string', 'max:200'],
            'addresses.billing.line2' => ['nullable', 'string', 'max:200'],
            'addresses.billing.city' => ['nullable', 'string', 'max:100'],
            'addresses.billing.state' => ['nullable', 'string', 'max:100'],
            'addresses.billing.zip' => ['nullable', 'string', 'max:20'],
            'addresses.billing.country' => ['nullable', 'string', 'max:2'],
            'addresses.pickups' => ['nullable', 'array'],
            'addresses.pickups.*.id' => ['nullable', 'integer', 'min:1'],
            'addresses.pickups.*.line1' => ['required_with:addresses.pickups', 'string', 'max:200'],
            'addresses.pickups.*.line2' => ['nullable', 'string', 'max:200'],
            'addresses.pickups.*.city' => ['required_with:addresses.pickups', 'string', 'max:100'],
            'addresses.pickups.*.state' => ['required_with:addresses.pickups', 'string', 'max:100'],
            'addresses.pickups.*.zip' => ['required_with:addresses.pickups', 'string', 'max:20'],
            'addresses.pickups.*.country' => ['nullable', 'string', 'max:2'],
            'users' => ['nullable', 'array'],
            'users.*.id' => ['required_with:users', 'integer', 'min:1'],
            'users.*.pickup_address_ids' => ['nullable', 'array'],
            'users.*.pickup_address_ids.*' => ['integer', 'min:1'],
            'activity_context_order_id' => ['nullable', 'integer', 'min:1'],
        ]);

        if (array_key_exists('customer_type', $data) && $data['customer_type'] === null) {
            unset($data['customer_type']);
        }

        $selectedUserId = (int) ($data['primary_contact_user_id'] ?? 0);
        if ($selectedUserId > 0) {
            $selectedUser = CompanyUser::query()
                ->where('company_id', $company->id)
                ->where('id', $selectedUserId)
                ->first();

            if (! $selectedUser) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Selected primary contact user does not belong to this company.',
                ], 422);
            }

            $data['primary_contact_name'] = $selectedUser->name;
            $data['primary_email'] = $selectedUser->email;
            $data['primary_phone'] = $selectedUser->phone;
        } else {
            $data['primary_contact_user_id'] = null;
        }
        $company->update(collect($data)->except(['addresses', 'activity_context_order_id'])->all());
        if (array_key_exists('project_manager', $data)) {
            app(CompanyAccountManagerSyncService::class)->propagateFromCompany(
                $company->fresh(),
                (string) ($data['project_manager'] ?? ''),
            );
        }
        // Only touch billing when the client explicitly sends addresses.billing so pickup-only
        // updates never overwrite billing (billing is set at company creation or via billing edit).
        if ($request->has('addresses.billing')) {
            $this->upsertAddress($company, 'billing', data_get($data, 'addresses.billing'));
        }
        $pickupAddressIds = $this->replacePickupAddresses($company, data_get($data, 'addresses.pickups'));
        $this->syncPrimaryUser($company);
        $this->syncUserPickupAssignments($company, data_get($data, 'users', []), $pickupAddressIds);

        $freshCompany = $company->fresh(['addresses', 'orders', 'users']);

        ActivityLogger::record(
            'companies.update',
            Company::class,
            (int) $company->id,
            [
                'name' => (string) $company->name,
                'before' => $before,
                'after' => [
                    'name' => (string) ($freshCompany->name ?? ''),
                    'primary_contact_name' => (string) ($freshCompany->primary_contact_name ?? ''),
                    'primary_email' => (string) ($freshCompany->primary_email ?? ''),
                    'primary_phone' => (string) ($freshCompany->primary_phone ?? ''),
                    'primary_contact_user_id' => (int) ($freshCompany->primary_contact_user_id ?? 0),
                    'project_manager' => (string) ($freshCompany->project_manager ?? ''),
                    'customer_type' => (string) ($freshCompany->customer_type ?? ''),
                    'lead_channel' => (string) ($freshCompany->lead_channel ?? ''),
                    'hear_about_us' => (string) ($freshCompany->hear_about_us ?? ''),
                    'is_new' => (bool) ($freshCompany->is_new ?? false),
                ],
            ],
            $request,
        );

        $contextOrderId = (int) ($data['activity_context_order_id'] ?? 0);
        if ($contextOrderId > 0) {
            $contextOrder = ErpOrder::query()
                ->where('id', $contextOrderId)
                ->where('company_id', $company->id)
                ->first();
            if ($contextOrder) {
                OrderSectionActivityLogger::logContactFromOrderContext(
                    $contextOrder,
                    OrderSectionActivityLogger::contactSnapshot($before),
                    OrderSectionActivityLogger::contactSnapshot([
                        'primary_contact_name' => (string) ($freshCompany->primary_contact_name ?? ''),
                        'primary_email' => (string) ($freshCompany->primary_email ?? ''),
                        'primary_phone' => (string) ($freshCompany->primary_phone ?? ''),
                    ]),
                    $request,
                    $request->user()?->id,
                );
            }
        }

        return response()->json([
            'status' => 'ok',
            'data' => $freshCompany,
        ]);
    }

    private function updateContactOnly(Request $request, Company $company)
    {
        $before = [
            'primary_contact_name' => (string) ($company->primary_contact_name ?? ''),
            'primary_email' => (string) ($company->primary_email ?? ''),
            'primary_phone' => (string) ($company->primary_phone ?? ''),
        ];

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'primary_contact_name' => ['nullable', 'string', 'max:150'],
            'primary_email' => ['nullable', 'email', 'max:150'],
            'primary_phone' => ['nullable', 'string', 'max:50'],
            'activity_context_order_id' => ['nullable', 'integer', 'min:1'],
        ]);

        $company->forceFill([
            'name' => $data['name'],
            'primary_contact_name' => $data['primary_contact_name'] ?? null,
            'primary_email' => $data['primary_email'] ?? null,
            'primary_phone' => $data['primary_phone'] ?? null,
        ])->save();

        $this->syncPrimaryUser($company->fresh() ?? $company);

        $freshCompany = $company->fresh(['addresses', 'orders', 'users']);

        $contextOrderId = (int) ($data['activity_context_order_id'] ?? 0);
        if ($contextOrderId > 0) {
            $contextOrder = ErpOrder::query()
                ->where('id', $contextOrderId)
                ->where('company_id', $company->id)
                ->first();
            if ($contextOrder) {
                OrderSectionActivityLogger::logContactFromOrderContext(
                    $contextOrder,
                    OrderSectionActivityLogger::contactSnapshot($before),
                    OrderSectionActivityLogger::contactSnapshot([
                        'primary_contact_name' => (string) ($freshCompany->primary_contact_name ?? ''),
                        'primary_email' => (string) ($freshCompany->primary_email ?? ''),
                        'primary_phone' => (string) ($freshCompany->primary_phone ?? ''),
                    ]),
                    $request,
                    $request->user()?->id,
                );
            }
        }

        return response()->json([
            'status' => 'ok',
            'data' => $freshCompany,
        ]);
    }

    private function updatePickupAddressesOnly(Request $request, Company $company)
    {
        if (! $request->has('addresses.pickups')) {
            return response()->json([
                'status' => 'error',
                'message' => 'Pickup address data is required.',
            ], 422);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'addresses.pickups' => ['required', 'array'],
            'addresses.pickups.*.id' => ['nullable', 'integer', 'min:1'],
            'addresses.pickups.*.line1' => ['required_with:addresses.pickups', 'string', 'max:200'],
            'addresses.pickups.*.line2' => ['nullable', 'string', 'max:200'],
            'addresses.pickups.*.city' => ['required_with:addresses.pickups', 'string', 'max:100'],
            'addresses.pickups.*.state' => ['required_with:addresses.pickups', 'string', 'max:100'],
            'addresses.pickups.*.zip' => ['required_with:addresses.pickups', 'string', 'max:20'],
            'addresses.pickups.*.country' => ['nullable', 'string', 'max:2'],
        ]);

        $this->replacePickupAddresses($company, data_get($data, 'addresses.pickups'));

        return response()->json([
            'status' => 'ok',
            'data' => $company->fresh(['addresses', 'orders', 'users']),
        ]);
    }

    private function syncPrimaryUser(Company $company): void
    {
        $name = trim((string) ($company->primary_contact_name ?? ''));
        $email = strtolower(trim((string) ($company->primary_email ?? '')));
        $phone = trim((string) ($company->primary_phone ?? ''));

        if ($name === '' && $email === '' && $phone === '') {
            return;
        }

        $query = CompanyUser::query()->where('company_id', $company->id);
        $user = null;
        $preferredId = (int) ($company->primary_contact_user_id ?? 0);
        if ($preferredId > 0) {
            $user = (clone $query)->where('id', $preferredId)->first();
        }

        if (! $user && $email !== '') {
            $user = (clone $query)->whereRaw('LOWER(email) = ?', [$email])->first();
        }

        if (! $user && $phone !== '') {
            $user = (clone $query)->where('phone', $phone)->first();
        }

        if (! $user && $name !== '') {
            $user = (clone $query)->whereRaw('LOWER(name) = ?', [strtolower($name)])->first();
        }

        if (! $user) {
            CompanyUser::query()->create([
                'company_id' => $company->id,
                'name' => $name !== '' ? $name : 'Primary Contact',
                'email' => $email !== '' ? $email : null,
                'phone' => $phone !== '' ? $phone : null,
                'role' => 'Primary Contact',
                'is_primary' => true,
            ]);
            $createdUser = CompanyUser::query()
                ->where('company_id', $company->id)
                ->whereRaw('LOWER(name) = ?', [strtolower($name !== '' ? $name : 'Primary Contact')])
                ->latest('id')
                ->first();
            if ($createdUser && (int) $company->primary_contact_user_id !== (int) $createdUser->id) {
                $company->forceFill(['primary_contact_user_id' => $createdUser->id])->saveQuietly();
            }

            CompanyUser::query()
                ->where('company_id', $company->id)
                ->where('id', '!=', $createdUser?->id ?? 0)
                ->update(['is_primary' => false]);
            return;
        }

        $user->update([
            'name' => $name !== '' ? $name : $user->name,
            'email' => $email !== '' ? $email : $user->email,
            'phone' => $phone !== '' ? $phone : $user->phone,
            'role' => $user->role ?: 'Primary Contact',
            'is_primary' => true,
        ]);

        CompanyUser::query()
            ->where('company_id', $company->id)
            ->where('id', '!=', $user->id)
            ->update(['is_primary' => false]);

        if ((int) $company->primary_contact_user_id !== (int) $user->id) {
            $company->forceFill(['primary_contact_user_id' => $user->id])->saveQuietly();
        }
    }

    private function upsertAddress(Company $company, string $kind, mixed $payload): void
    {
        if (! is_array($payload) || trim((string) ($payload['line1'] ?? '')) === '') {
            return;
        }

        $address = CompanyAddress::query()
            ->where('company_id', $company->id)
            ->where('kind', $kind)
            ->orderBy('id')
            ->first();

        $data = [
            'company_id' => $company->id,
            'kind' => $kind,
            'line1' => (string) ($payload['line1'] ?? ''),
            'line2' => $payload['line2'] ?? null,
            'city' => (string) ($payload['city'] ?? ''),
            'state' => (string) ($payload['state'] ?? ''),
            'zip' => (string) ($payload['zip'] ?? ''),
            'country' => strtoupper((string) ($payload['country'] ?? 'US')),
        ];

        if ($address) {
            $address->update($data);
            return;
        }

        CompanyAddress::query()->create($data);
    }

    private function replacePickupAddresses(Company $company, mixed $pickups): array
    {
        if (! is_array($pickups)) {
            return CompanyAddress::query()
                ->where('company_id', $company->id)
                ->where('kind', 'pickup')
                ->pluck('id')
                ->all();
        }

        $cleanPickups = collect($pickups)
            ->filter(fn ($pickup) => is_array($pickup) && trim((string) ($pickup['line1'] ?? '')) !== '')
            ->values();

        $keptIds = [];
        foreach ($cleanPickups as $pickup) {
            $addressId = (int) ($pickup['id'] ?? 0);
            $address = null;
            if ($addressId > 0) {
                $address = CompanyAddress::query()
                    ->where('company_id', $company->id)
                    ->where('kind', 'pickup')
                    ->where('id', $addressId)
                    ->first();
            }

            $payload = [
                'company_id' => $company->id,
                'kind' => 'pickup',
                'line1' => (string) ($pickup['line1'] ?? ''),
                'line2' => $pickup['line2'] ?? null,
                'city' => (string) ($pickup['city'] ?? ''),
                'state' => (string) ($pickup['state'] ?? ''),
                'zip' => (string) ($pickup['zip'] ?? ''),
                'country' => strtoupper((string) ($pickup['country'] ?? 'US')),
            ];

            if ($address) {
                $address->update($payload);
                $keptIds[] = $address->id;
                continue;
            }

            $created = CompanyAddress::query()->create($payload);
            $keptIds[] = $created->id;
        }

        if ($keptIds !== []) {
            $lockedAddressIds = $company->orders()
                ->whereNotNull('pickup_address_id')
                ->pluck('pickup_address_id')
                ->map(fn ($id) => (int) $id)
                ->filter(fn ($id) => $id > 0)
                ->all();

            CompanyAddress::query()
                ->where('company_id', $company->id)
                ->where('kind', 'pickup')
                ->whereNotIn('id', $keptIds)
                ->whereNotIn('id', $lockedAddressIds)
                ->delete();
        }

        return $keptIds;
    }

    private function syncUserPickupAssignments(Company $company, mixed $usersPayload, array $allowedPickupIds): void
    {
        if (! is_array($usersPayload)) {
            return;
        }

        $allowedLookup = array_flip($allowedPickupIds);
        foreach ($usersPayload as $row) {
            if (! is_array($row)) {
                continue;
            }
            $userId = (int) ($row['id'] ?? 0);
            if ($userId <= 0) {
                continue;
            }
            $user = CompanyUser::query()
                ->where('company_id', $company->id)
                ->where('id', $userId)
                ->first();
            if (! $user) {
                continue;
            }
            $pickupIds = collect((array) ($row['pickup_address_ids'] ?? []))
                ->map(fn ($id) => (int) $id)
                ->filter(fn ($id) => $id > 0 && isset($allowedLookup[$id]))
                ->unique()
                ->values()
                ->all();
            $user->pickupAddresses()->sync($pickupIds);
        }
    }

    private static function timestampString(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        try {
            return Carbon::parse($value)->toIso8601String();
        } catch (\Throwable) {
            return trim((string) $value);
        }
    }
}
