<?php

namespace App\Http\Controllers\Api\Crm;

use App\Enums\ErpOrderStatus;
use App\Permissions\ErpOrderDetailEditPermissions;
use App\Support\SummaryTestResultFields;
use App\Permissions\ErpOrderViewPermissions;
use App\Permissions\ErpStatusUpdatePermissions;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Crm\IngestOrderRequest;
use App\Models\Crm\ErpOrder;
use App\Models\Crm\ErpOrderDetail;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\Crm\OrderSectionActivityLogger;
use App\Services\Crm\CompanyAccountManagerSyncService;
use App\Services\Crm\CrmOrderIngestService;
use App\Services\Crm\ErpOrderStatusService;
use App\Services\Crm\OrderCertificateService;
use App\Services\Crm\OrderLeadImageService;
use App\Services\Crm\OrderPickupPhotoService;
use App\Services\Crm\OrderRelationalPayloadService;
use App\Services\Crm\OrderSummaryPhotoService;
use App\Services\Crm\PickupBySyncService;
use App\Services\Crm\SummarySerialNumberValidator;
use App\Services\Notifications\NotificationSlaScanner;
use App\Support\MarketplaceListedType;
use App\Support\MarketplaceListingStatus;
use App\Support\MarketplaceReturnProcessing;
use App\Support\MarketplaceServiceExclusion;
use App\Support\MarketplacePkStatus;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class OrderIngestController extends Controller
{
    /** Summary JSON keys editable only via patchMarketplaceSummaryRow (never order schedule / wipe dates). */
    private const MARKETPLACE_PK_SUMMARY_FIELDS = [
        'pk_status',
        'pk_date',
        'asin',
        'pk_team_notes',
        'marketplace_adjustments',
    ];

    /** Row-level marketplace workflow stamps — must survive summary table unlock/re-normalize. */
    private const MARKETPLACE_WORKFLOW_SUMMARY_FIELDS = [
        'marketplace_pushed_at',
        'marketplace_pushed_by',
        'marketplace_processed_at',
        'marketplace_processed_by',
        'marketplace_shipment_id',
        'marketplace_listing_status',
        'marketplace_listed_at',
        'marketplace_listed_type',
        'pulled',
        'lost',
    ];

    /** MySQL generated columns — must never be written directly. */
    private const SUMMARY_ROW_GENERATED_COLUMNS = [
        'serial_number_norm',
    ];

    public function __construct(
        private readonly CrmOrderIngestService $ingestService,
        private readonly OrderCertificateService $certificateService,
        private readonly OrderPickupPhotoService $pickupPhotoService,
        private readonly OrderLeadImageService $leadImageService,
        private readonly OrderSummaryPhotoService $summaryPhotoService,
        private readonly CompanyAccountManagerSyncService $accountManagerSync,
        private readonly ErpOrderStatusService $orderStatusService,
        private readonly NotificationSlaScanner $notificationScanner,
    ) {}

    public function store(IngestOrderRequest $request)
    {
        $idempotencyKey = (string) $request->header('X-Idempotency-Key', '');
        $result = $this->ingestService->ingest($request->validated(), $idempotencyKey ?: null);

        if (($result['duplicated'] ?? false) === true) {
            return response()->json($result, 409);
        }

        return response()->json($result, 201);
    }

    public function show(ErpOrder $order)
    {
        return response()->json([
            'status' => 'ok',
            'data' => $this->orderForResponse($order, ['company.addresses', 'company.users.pickupAddresses', 'detailRows']),
        ]);
    }

    public function leadInformation(ErpOrder $order)
    {
        return response()->json([
            'status' => 'ok',
            'data' => [
                'found' => true,
                'lead_message' => trim((string) ($order->message ?? '')),
                'lead_images_json' => $order->lead_images_json ?? [],
            ],
        ]);
    }

    /** Order-level push: sets order.marketplace_pushed_at and stamps every summary row. */
    public function pushToMarketplace(Request $request, ErpOrder $order)
    {
        if ($order->marketplace_pushed_at !== null) {
            return response()->json([
                'status' => 'error',
                'message' => 'Order was already pushed to Marketplace.',
            ], 422);
        }

        $pushedAt = now();
        $this->stampAllMarketplaceSummaryRowsPushed($order, $pushedAt, $request->user());
        $order->forceFill(['marketplace_pushed_at' => $pushedAt])->save();

        ActivityLogger::record(
            'order.marketplace_pushed',
            'erp_order',
            (int) $order->id,
            [
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'company_id' => (int) $order->company_id,
            ],
        );

        return response()->json([
            'status' => 'ok',
            'data' => $this->orderForResponse($order->fresh() ?? $order),
        ]);
    }

    /**
     * Audit when a user leaves order detail with unsaved summary / rough-weight table edits.
     */
    public function logUnsavedChangesDiscarded(Request $request, ErpOrder $order)
    {
        $data = $request->validate([
            'unsaved_sections' => ['required', 'array', 'min:1'],
            'unsaved_sections.*' => ['string', Rule::in(['summary_table', 'rough_weight'])],
            'choice' => ['required', 'string', Rule::in(['leave_without_saving'])],
            'navigation_target' => ['nullable', 'string', 'max:255'],
        ]);

        $user = $request->user();

        ActivityLogger::record(
            'erp_order.unsaved_changes_discarded',
            'erp_order',
            (int) $order->id,
            [
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'company_id' => (int) $order->company_id,
                'unsaved_sections' => $data['unsaved_sections'],
                'choice' => $data['choice'],
                'navigation_target' => $data['navigation_target'] ?? null,
                'actor_email' => (string) ($user?->email ?? ''),
                'actor_name' => (string) ($user?->name ?? ''),
            ],
        );

        return response()->json(['status' => 'ok']);
    }

    /**
     * Update marketplace-only PK columns on one summary row.
     * Does not modify pickup/delivered dates, wipe calendar, marketplace_pushed_at, or order status tracks.
     */
    public function patchMarketplaceSummaryRow(Request $request, ErpOrder $order)
    {
        $user = $request->user();
        if (! $user || ! $user->can('orders.detail.marketplace.edit')) {
            return response()->json([
                'status' => 'error',
                'message' => 'You do not have permission to edit marketplace fields.',
            ], 403);
        }

        $data = $request->validate([
            'serial_number' => ['nullable', 'string', 'max:150'],
            'order_id' => ['nullable', 'string', 'max:100'],
            'pk_status' => [
                'nullable',
                'string',
                'max:100',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! MarketplacePkStatus::isAllowed(is_string($value) ? $value : null)) {
                        $fail('The selected PK status is not valid.');
                    }
                },
            ],
            'pk_date' => ['nullable', 'string', 'max:50'],
            'asin' => ['nullable', 'string', 'max:100'],
            'pk_team_notes' => ['nullable', 'string', 'max:5000'],
            'marketplace_shipment_id' => ['nullable', 'string', 'max:150'],
            'marketplace_shipment_date' => ['nullable', 'string', 'max:50'],
            'marketplace_listing_status' => [
                'nullable',
                'string',
                'max:50',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! MarketplaceListingStatus::isAllowed(is_string($value) ? $value : null)) {
                        $fail('The selected listing status is not valid.');
                    }
                },
            ],
            'marketplace_listed_type' => [
                'nullable',
                'string',
                'max:100',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! MarketplaceListedType::isAllowed(is_string($value) ? $value : null)) {
                        $fail('The selected marketplace listed type is not valid.');
                    }
                },
            ],
            'marketplace_adjustments' => ['nullable', 'array', 'max:20'],
            'marketplace_adjustments.*.id' => ['nullable', 'string', 'max:80'],
            'marketplace_adjustments.*.label' => ['nullable', 'string', 'max:80'],
            'marketplace_adjustments.*.value' => ['nullable', 'string', 'max:500'],
            'marketplace_adjustments.*.enabled' => ['nullable', 'boolean'],
            'marketplace_adjustments.*.custom' => ['nullable', 'boolean'],
            'move_to_processed' => ['nullable', 'boolean'],
            'move_to_listed' => ['nullable', 'boolean'],
            'push_to_marketplace' => ['nullable', 'boolean'],
            'mark_pulled' => ['nullable', 'boolean'],
            'mark_lost' => ['nullable', 'boolean'],
            'unlist' => ['nullable', 'boolean'],
            'unlist_reason' => ['required_if:unlist,1,true', 'nullable', 'string', 'max:5000'],
        ]);

        $serial = strtolower(trim((string) ($data['serial_number'] ?? '')));
        $orderId = strtolower(trim((string) ($data['order_id'] ?? '')));
        if ($serial === '' && $orderId === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'serial_number or order_id is required to identify the row.',
            ], 422);
        }

        $pushToMarketplace = ! empty($data['push_to_marketplace']);
        $moveToProcessed = ! empty($data['move_to_processed']);
        $moveToListed = ! empty($data['move_to_listed']);
        $markPulled = ! empty($data['mark_pulled']);
        $markLost = ! empty($data['mark_lost']);
        $unlist = ! empty($data['unlist']);
        $unlistReason = array_key_exists('unlist_reason', $data)
            ? trim((string) ($data['unlist_reason'] ?? ''))
            : '';

        $pkStatus = array_key_exists('pk_status', $data)
            ? MarketplacePkStatus::normalize($data['pk_status'] ?? null)
            : null;
        $pkDate = array_key_exists('pk_date', $data) ? trim((string) ($data['pk_date'] ?? '')) : null;
        $asin = array_key_exists('asin', $data) ? trim((string) ($data['asin'] ?? '')) : null;
        $pkTeamNotes = array_key_exists('pk_team_notes', $data) ? trim((string) ($data['pk_team_notes'] ?? '')) : null;
        $marketplaceShipmentId = array_key_exists('marketplace_shipment_id', $data)
            ? trim((string) ($data['marketplace_shipment_id'] ?? ''))
            : null;
        $marketplaceShipmentDate = array_key_exists('marketplace_shipment_date', $data)
            ? $this->normalizeMarketplaceShipmentDate($data['marketplace_shipment_date'] ?? null)
            : null;
        $marketplaceListingStatus = array_key_exists('marketplace_listing_status', $data)
            ? MarketplaceListingStatus::normalize($data['marketplace_listing_status'] ?? null)
            : null;
        $marketplaceListedType = array_key_exists('marketplace_listed_type', $data)
            ? MarketplaceListedType::normalize($data['marketplace_listed_type'] ?? null)
            : null;
        $marketplaceAdjustments = array_key_exists('marketplace_adjustments', $data)
            ? $this->normalizeMarketplaceAdjustments((array) ($data['marketplace_adjustments'] ?? []))
            : null;

        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);
        $rowRef = $this->findMarketplaceSummaryRowRef($devices, $serial, $orderId);
        $relationalOnlyPatch = false;
        $summary = [];
        $device = [];

        if ($rowRef === null) {
            $relationalRow = $this->findRelationalSummaryRow($order->id, $serial, $orderId);
            if ($relationalRow !== null) {
                if (MarketplaceReturnProcessing::isReturnProcessingOrderId((string) ($relationalRow->order_id ?? ''))) {
                    $relationalOnlyPatch = true;
                    $summary = $this->relationalRowToSummaryArray($relationalRow);
                    $device = ['inventory_type' => (string) ($relationalRow->inventory_type ?? '')];
                } else {
                    $rowRef = $this->ensureCrmSummaryRowFromRelational($devices, $relationalRow);
                    if ($rowRef !== null) {
                        $inventoryDetail['devices'] = $devices;
                        $payload['inventory_detail'] = $inventoryDetail;
                    }
                }
            }
        }

        if ($rowRef === null && ! $relationalOnlyPatch) {
            return response()->json([
                'status' => 'error',
                'message' => 'Could not find a matching summary row for this order.',
            ], 404);
        }

        if (! $relationalOnlyPatch) {
            $summary = $this->readMarketplaceSummaryRow($devices, $rowRef);
            $device = (array) ($devices[$rowRef['device']] ?? []);
        }
        $inventoryType = trim((string) ($summary['device_type'] ?? $device['inventory_type'] ?? ''));
        $dataClassification = MarketplaceServiceExclusion::resolveRowDataClassification(
            $inventoryType,
            (string) ($device['inventory_type'] ?? ''),
            isset($summary['data_classification']) ? (string) $summary['data_classification'] : null,
        );

        if (
            ($pushToMarketplace || $moveToProcessed || $moveToListed)
            && MarketplaceServiceExclusion::rowExcludedFromMarketplace(
                $order,
                $inventoryType,
                (string) ($device['inventory_type'] ?? ''),
                $dataClassification,
            )
        ) {
            $message = MarketplaceServiceExclusion::orderHasService($order, MarketplaceServiceExclusion::LAPTOP_PHYSICAL_DESTRUCTION_SERVICE)
                && MarketplaceServiceExclusion::isLaptopInventoryType($inventoryType)
                ? 'Laptop inventory cannot be sent to Marketplace when Laptop Physical Destruction is selected.'
                : 'Non-data-bearing inventory cannot be sent to Marketplace when Networking Device Physical Destruction is selected.';

            return response()->json([
                'status' => 'error',
                'message' => $message,
            ], 422);
        }

        // Marketplace edits require the row itself to be on Marketplace; the
        // order-level timestamp alone is not enough.
        if (! $pushToMarketplace && trim((string) ($summary['marketplace_pushed_at'] ?? '')) === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'This row has not been pushed to Marketplace.',
            ], 422);
        }

        $summaryBefore = [
            'pk_status' => (string) ($summary['pk_status'] ?? ''),
            'pk_date' => (string) ($summary['pk_date'] ?? ''),
            'asin' => (string) ($summary['asin'] ?? ''),
            'pk_team_notes' => (string) ($summary['pk_team_notes'] ?? ''),
            'marketplace_processed_at' => (string) ($summary['marketplace_processed_at'] ?? ''),
            'marketplace_shipment_id' => (string) ($summary['marketplace_shipment_id'] ?? ''),
            'marketplace_shipment_date' => (string) ($summary['marketplace_shipment_date'] ?? ''),
            'marketplace_listing_status' => (string) ($summary['marketplace_listing_status'] ?? ''),
            'marketplace_listed_type' => (string) ($summary['marketplace_listed_type'] ?? ''),
            'marketplace_pushed_at' => (string) ($summary['marketplace_pushed_at'] ?? ''),
            'marketplace_pushed_by' => (string) ($summary['marketplace_pushed_by'] ?? ''),
            'marketplace_adjustments' => (array) ($summary['marketplace_adjustments'] ?? []),
            'marketplace_unlist_reason' => (string) ($summary['marketplace_unlist_reason'] ?? ''),
            'marketplace_unlisted_at' => (string) ($summary['marketplace_unlisted_at'] ?? ''),
            'pulled' => (int) ($summary['pulled'] ?? 0),
            'lost' => (int) ($summary['lost'] ?? 0),
        ];

        if ($marketplaceListingStatus !== null && MarketplaceListingStatus::isUnlistAction($marketplaceListingStatus)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Use the unlist action and provide a reason.',
            ], 422);
        }

        if ($pkStatus !== null) {
            $summary['pk_status'] = $pkStatus;
        }
        if ($pkDate !== null) {
            $summary['pk_date'] = $pkDate;
        }
        if ($asin !== null) {
            $summary['asin'] = $asin;
        }
        if ($pkTeamNotes !== null) {
            $summary['pk_team_notes'] = $pkTeamNotes;
        }
        if ($marketplaceAdjustments !== null) {
            $summary['marketplace_adjustments'] = $marketplaceAdjustments;
        }

        if (
            $marketplaceShipmentId !== null
            || $marketplaceShipmentDate !== null
            || $marketplaceListingStatus !== null
            || $marketplaceListedType !== null
        ) {
            if (trim((string) ($summary['marketplace_processed_at'] ?? '')) === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Row must be on Processed before setting shipment, listing status, or marketplace listed type.',
                ], 422);
            }
        }

        if ($marketplaceListedType !== null) {
            $summary['marketplace_listed_type'] = $marketplaceListedType;
            if (! MarketplaceListedType::requiresShipment($marketplaceListedType)) {
                $summary['marketplace_shipment_id'] = '';
                $summary['marketplace_shipment_date'] = '';
                $marketplaceShipmentId = null;
                $marketplaceShipmentDate = null;
            }
        }

        $effectiveListedType = $marketplaceListedType !== null
            ? $marketplaceListedType
            : MarketplaceListedType::normalize($summary['marketplace_listed_type'] ?? null);
        if (
            MarketplaceListedType::requiresShipment($effectiveListedType)
            && ($marketplaceListedType !== null || $marketplaceShipmentId !== null || $marketplaceShipmentDate !== null)
        ) {
            $nextShipmentId = $marketplaceShipmentId !== null
                ? $marketplaceShipmentId
                : trim((string) ($summary['marketplace_shipment_id'] ?? ''));
            $nextShipmentDate = $marketplaceShipmentDate !== null
                ? $marketplaceShipmentDate
                : trim((string) ($summary['marketplace_shipment_date'] ?? ''));
            if ($nextShipmentId === '' || $nextShipmentDate === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Shipment ID and Shipment Date are required when Marketplace Listed is FBA.',
                ], 422);
            }
        }

        if ($marketplaceShipmentId !== null) {
            $summary['marketplace_shipment_id'] = $marketplaceShipmentId;
        }
        if ($marketplaceShipmentDate !== null) {
            $summary['marketplace_shipment_date'] = $marketplaceShipmentDate;
        }
        if ($marketplaceListingStatus !== null) {
            $summary['marketplace_listing_status'] = $marketplaceListingStatus;
            if (MarketplaceListingStatus::isSold($marketplaceListingStatus)) {
                $summary['marketplace_listed_at'] = now()->toIso8601String();
            } else {
                $summary['marketplace_listed_at'] = '';
            }
        }

        if ($pushToMarketplace) {
            if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) !== '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This row is already on Marketplace.',
                ], 422);
            }
            // Row-level push only — does not set order.marketplace_pushed_at (order-level workflow).
            $summary['marketplace_pushed_at'] = now()->toIso8601String();
            $summary['marketplace_pushed_by'] = (string) ($user->name ?? $user->email ?? 'User #'.$user->id);
        }

        if ($moveToProcessed) {
            $existingPk = MarketplacePkStatus::normalize($summary['pk_status'] ?? null);
            if ($existingPk === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Set PK status before moving this row to Processed.',
                ], 422);
            }
            if (trim((string) ($summary['marketplace_processed_at'] ?? '')) !== '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This row is already on Processed.',
                ], 422);
            }
            $summary['marketplace_processed_at'] = now()->toIso8601String();
            $summary['marketplace_processed_by'] = (string) ($user->name ?? $user->email ?? 'User #'.$user->id);
            $summary['marketplace_unlisted_at'] = '';
            if (trim((string) ($summary['marketplace_shipment_date'] ?? '')) === '') {
                $summary['marketplace_shipment_date'] = now()->format('Y-m-d');
            }
        }

        if ($moveToListed) {
            if (trim((string) ($summary['marketplace_processed_at'] ?? '')) === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Row must be on Processed before moving to Listed.',
                ], 422);
            }
            $existingListingStatus = MarketplaceListingStatus::normalize($summary['marketplace_listing_status'] ?? null);
            if ($existingListingStatus === MarketplaceListingStatus::ACTIVE_LISTING) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This row is already on Listed.',
                ], 422);
            }
            $effectiveListedType = MarketplaceListedType::normalize($summary['marketplace_listed_type'] ?? null);
            if ($effectiveListedType === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Set Marketplace Listed type before moving this row to Listed.',
                ], 422);
            }
            if (MarketplaceListedType::requiresShipment($effectiveListedType)) {
                $nextShipmentId = trim((string) ($summary['marketplace_shipment_id'] ?? ''));
                $nextShipmentDate = trim((string) ($summary['marketplace_shipment_date'] ?? ''));
                if ($nextShipmentId === '' || $nextShipmentDate === '') {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Shipment ID and Shipment Date are required when Marketplace Listed is FBA.',
                    ], 422);
                }
            }
            $summary['marketplace_listing_status'] = MarketplaceListingStatus::ACTIVE_LISTING;
            $summary['marketplace_listed_at'] = '';
        }

        if ($markPulled) {
            if (trim((string) ($summary['marketplace_processed_at'] ?? '')) === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Row must be on Processed before marking as pulled.',
                ], 422);
            }
            if ((int) ($summary['pulled'] ?? 0) === 1) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This row is already pulled.',
                ], 422);
            }
            $summary['pulled'] = 1;
        }

        if ($markLost) {
            if (trim((string) ($summary['marketplace_processed_at'] ?? '')) === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Row must be on Processed before marking as lost.',
                ], 422);
            }
            if ((int) ($summary['lost'] ?? 0) === 1) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'This row is already lost.',
                ], 422);
            }
            $summary['lost'] = 1;
        }

        if ($unlist) {
            if ($unlistReason === '') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Unlist reason is required.',
                ], 422);
            }
            if (! MarketplaceListingStatus::isActiveListing($summary['marketplace_listing_status'] ?? null)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Only active listings can be unlisted.',
                ], 422);
            }
            $summary['marketplace_listing_status'] = '';
            $summary['marketplace_listed_at'] = '';
            $summary['marketplace_processed_at'] = '';
            $summary['marketplace_processed_by'] = '';
            if (MarketplacePkStatus::isListedPkStatus($summary['pk_status'] ?? null)) {
                $summary['pk_status'] = '';
                $summary['pk_date'] = '';
            }
            $summary['marketplace_unlist_reason'] = $unlistReason;
            $summary['marketplace_unlisted_at'] = now()->toIso8601String();
        }

        $summaryAfter = [
            'pk_status' => (string) ($summary['pk_status'] ?? ''),
            'pk_date' => (string) ($summary['pk_date'] ?? ''),
            'asin' => (string) ($summary['asin'] ?? ''),
            'pk_team_notes' => (string) ($summary['pk_team_notes'] ?? ''),
            'marketplace_processed_at' => (string) ($summary['marketplace_processed_at'] ?? ''),
            'marketplace_shipment_id' => (string) ($summary['marketplace_shipment_id'] ?? ''),
            'marketplace_shipment_date' => (string) ($summary['marketplace_shipment_date'] ?? ''),
            'marketplace_listing_status' => (string) ($summary['marketplace_listing_status'] ?? ''),
            'marketplace_listed_type' => (string) ($summary['marketplace_listed_type'] ?? ''),
            'marketplace_listed_at' => (string) ($summary['marketplace_listed_at'] ?? ''),
            'marketplace_pushed_at' => (string) ($summary['marketplace_pushed_at'] ?? ''),
            'marketplace_pushed_by' => (string) ($summary['marketplace_pushed_by'] ?? ''),
            'marketplace_adjustments' => (array) ($summary['marketplace_adjustments'] ?? []),
            'marketplace_unlist_reason' => (string) ($summary['marketplace_unlist_reason'] ?? ''),
            'marketplace_unlisted_at' => (string) ($summary['marketplace_unlisted_at'] ?? ''),
            'pulled' => (int) ($summary['pulled'] ?? 0),
            'lost' => (int) ($summary['lost'] ?? 0),
        ];

        $activityAction = 'order.marketplace_summary_row_updated';
        if ($pushToMarketplace) {
            $activityAction = 'order.marketplace_summary_row_pushed';
        } elseif ($moveToProcessed) {
            $activityAction = 'order.marketplace_summary_row_processed';
        } elseif ($markPulled) {
            $activityAction = 'order.marketplace_summary_row_pulled';
        } elseif ($markLost) {
            $activityAction = 'order.marketplace_summary_row_lost';
        } elseif ($unlist) {
            $activityAction = 'order.marketplace_summary_row_unlisted';
        }

        if ($relationalOnlyPatch) {
            $this->persistRelationalMarketplaceSummaryRow($order, $summary);

            ActivityLogger::record(
                $activityAction,
                'erp_order',
                (int) $order->id,
                [
                    'source_order_id' => (string) ($order->source_order_id ?? ''),
                    'serial_number' => (string) ($summary['serial_number'] ?? ''),
                    'order_id' => (string) ($summary['order_id'] ?? ''),
                    'before' => $summaryBefore,
                    'after' => $summaryAfter,
                ],
                $request,
                $request->user()?->id,
            );

            if ($unlist) {
                $this->dispatchMarketplaceUnlistedNotification($order, $summary);
            }

            return response()->json([
                'status' => 'ok',
                'data' => $this->orderForResponse($order),
            ]);
        }

        $this->writeMarketplaceSummaryRow($devices, $rowRef, $summary);
        $inventoryDetail['devices'] = $devices;
        $payload['inventory_detail'] = $inventoryDetail;
        $order->crm_payload_json = $payload;
        $order->save();

        $this->persistRelationalMarketplaceSummaryRow($order, $summary);

        $resolvedPkStatus = (string) ($summary['pk_status'] ?? '');
        $resolvedAsin = (string) ($summary['asin'] ?? '');
        $resolvedPkTeamNotes = (string) ($summary['pk_team_notes'] ?? '');

        $detailQuery = ErpOrderDetail::query()->where('erp_order_id', $order->id);
        if ($serial !== '') {
            $detailQuery->whereRaw('LOWER(serial_number) = ?', [$serial]);
        } elseif ($orderId !== '') {
            $detailQuery->where(function ($query) use ($orderId) {
                $query->whereRaw('LOWER(order_seq) = ?', [$orderId])
                    ->orWhereRaw('LOWER(order_seq) LIKE ?', ['%'.$orderId]);
            });
        }
        $detailRow = $detailQuery->first();
        if ($detailRow) {
            $detailRow->forceFill([
                'pk_status' => $resolvedPkStatus !== '' ? $resolvedPkStatus : $detailRow->pk_status,
                'asin' => $resolvedAsin !== '' ? $resolvedAsin : $detailRow->asin,
                'notes' => $resolvedPkTeamNotes !== '' ? $resolvedPkTeamNotes : $detailRow->notes,
            ])->save();
        }

        ActivityLogger::record(
            $activityAction,
            'erp_order',
            (int) $order->id,
            [
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'serial_number' => (string) ($summary['serial_number'] ?? ''),
                'order_id' => (string) ($summary['order_id'] ?? ''),
                'before' => $summaryBefore,
                'after' => $summaryAfter,
            ],
            $request,
            $request->user()?->id,
        );

        if ($unlist) {
            $this->dispatchMarketplaceUnlistedNotification($order->fresh() ?? $order, $summary);
        }

        return response()->json([
            'status' => 'ok',
            'data' => $this->orderForResponse($order->fresh() ?? $order),
        ]);
    }

    /**
     * Update serialization summary fields on a returned inventory row (Marketplace → Returns).
     */
    public function patchReturnsSummaryRow(Request $request, ErpOrder $order)
    {
        $user = $request->user();
        if (
            ! $user
            || (
                ! $user->can('orders.detail.marketplace.edit')
                && ! $user->can(ErpOrderDetailEditPermissions::SUMMARY_TABLE_EDIT)
                && ! $user->can('orders.detail.summary.edit')
            )
        ) {
            return response()->json([
                'status' => 'error',
                'message' => 'You do not have permission to edit returns summary fields.',
            ], 403);
        }

        $stringFieldRules = [
            'device_type' => ['nullable', 'string', 'max:120'],
            'location' => ['nullable', 'string', 'max:255'],
            'part_number' => ['nullable', 'string', 'max:120'],
            'serial_number' => ['nullable', 'string', 'max:150'],
            'model_type' => ['nullable', 'string', 'max:255'],
            'processor' => ['nullable', 'string', 'max:255'],
            'gpu' => ['nullable', 'string', 'max:255'],
            'ram' => ['nullable', 'string', 'max:120'],
            'storage' => ['nullable', 'string', 'max:255'],
            'os' => ['nullable', 'string', 'max:255'],
            'battery_health' => ['nullable', 'string', 'max:120'],
            'display' => ['nullable', 'string', 'max:255'],
            'touch' => ['nullable', 'string', 'max:120'],
            'cosmetic_condition_grade' => ['nullable', 'string', 'max:120'],
            'data_wipe_calendar' => ['nullable', 'string', 'max:64'],
            'erasure_method_1' => ['nullable', 'string', 'max:255'],
            'erasure_result_1' => ['nullable', 'string', 'max:255'],
            'hdd_model' => ['nullable', 'string', 'max:255'],
            'hdd_serial_number' => ['nullable', 'string', 'max:150'],
            'secondary_hdd_model' => ['nullable', 'string', 'max:255'],
            'secondary_hdd_serial_number' => ['nullable', 'string', 'max:150'],
            'returns_next_step' => ['nullable', 'string', 'max:255'],
            'returns_notes' => ['nullable', 'string', 'max:5000'],
        ];
        foreach (SummaryTestResultFields::KEYS as $testKey) {
            $stringFieldRules[$testKey] = ['nullable', 'string', 'max:120'];
        }

        $data = $request->validate(array_merge([
            'lookup_serial_number' => ['nullable', 'string', 'max:150'],
            'lookup_order_id' => ['nullable', 'string', 'max:100'],
            'return_to_processed' => ['nullable', 'boolean'],
            'data_wipe_enabled' => ['nullable', 'boolean'],
        ], $stringFieldRules));

        $lookupSerial = strtolower(trim((string) ($data['lookup_serial_number'] ?? $data['serial_number'] ?? '')));
        $lookupOrderId = strtolower(trim((string) ($data['lookup_order_id'] ?? $data['order_id'] ?? '')));
        if ($lookupSerial === '' && $lookupOrderId === '') {
            return response()->json([
                'status' => 'error',
                'message' => 'serial_number or order_id is required to identify the row.',
            ], 422);
        }

        if (! $this->summaryRowIsReturned($order, $lookupSerial, $lookupOrderId)) {
            return response()->json([
                'status' => 'error',
                'message' => 'This row is not marked as returned.',
            ], 422);
        }

        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);
        $rowRef = $this->findMarketplaceSummaryRowRef($devices, $lookupSerial, $lookupOrderId);
        $summary = $rowRef !== null
            ? $this->readMarketplaceSummaryRow($devices, $rowRef)
            : [];

        if (! empty($data['return_to_processed'])) {
            return $this->returnSummaryRowToProcessed(
                $request,
                $order,
                $user,
                $lookupSerial,
                $lookupOrderId,
                $rowRef,
                $devices,
                $inventoryDetail,
                $payload,
                $summary,
            );
        }

        $summaryBefore = $summary;
        $updates = [];
        foreach ($stringFieldRules as $field => $_rule) {
            if (! array_key_exists($field, $data)) {
                continue;
            }
            $value = trim((string) ($data[$field] ?? ''));
            $updates[$field] = $value;
            if ($rowRef !== null) {
                $summary[$field] = $value;
            }
        }
        if (array_key_exists('data_wipe_enabled', $data)) {
            $enabled = (bool) $data['data_wipe_enabled'];
            $updates['data_wipe_enabled'] = $enabled;
            if ($rowRef !== null) {
                $summary['data_wipe_enabled'] = $enabled;
            }
        }

        if ($updates === []) {
            return response()->json([
                'status' => 'error',
                'message' => 'No summary fields were provided to update.',
            ], 422);
        }

        if ($rowRef !== null) {
            $this->writeMarketplaceSummaryRow($devices, $rowRef, $summary);
            $inventoryDetail['devices'] = $devices;
            $payload['inventory_detail'] = $inventoryDetail;
            $order->crm_payload_json = $payload;
            $order->save();
        }

        $this->persistReturnsSummaryRowFields($order, $lookupSerial, $lookupOrderId, $updates);

        ActivityLogger::record(
            'order.returns_summary_row_updated',
            'erp_order',
            (int) $order->id,
            [
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'serial_number' => (string) ($updates['serial_number'] ?? $summary['serial_number'] ?? ''),
                'order_id' => (string) ($updates['order_id'] ?? $summary['order_id'] ?? $data['order_id'] ?? ''),
                'before' => $summaryBefore,
                'after' => $updates,
            ],
            $request,
            $user->id,
        );

        $relationalSummary = $this->readReturnedSummaryRowFields($order, $lookupSerial, $lookupOrderId);

        return response()->json([
            'status' => 'ok',
            'data' => [
                'returns_summary' => $relationalSummary,
                'serial_number' => (string) ($relationalSummary['serial_number'] ?? ''),
                'order_id' => (string) ($relationalSummary['order_id'] ?? ''),
            ],
        ]);
    }

    /**
     * Push a returned row back to Processed while keeping the original sold line intact.
     *
     * Example: sold row HB057929-28 stays on Sold; return push creates HB057929-28-R1 on Processed.
     *
     * @param  array<int, mixed>  $devices
     * @param  array<string, mixed>  $summary
     */
    private function returnSummaryRowToProcessed(
        Request $request,
        ErpOrder $order,
        User $user,
        string $lookupSerial,
        string $lookupOrderId,
        ?array $rowRef,
        array &$devices,
        array $inventoryDetail,
        array $payload,
        array $summary,
    ) {
        $relationalRow = $this->returnedSummaryRowQuery($order->id, $lookupSerial, $lookupOrderId)->first();
        if (! $relationalRow) {
            return response()->json([
                'status' => 'error',
                'message' => 'Returned row was not found.',
            ], 404);
        }

        $processedStamp = now()->toIso8601String();
        $processedBy = (string) ($user->name ?? $user->email ?? 'User #'.$user->id);

        $sourceOrderLineId = trim((string) ($relationalRow->order_id ?? $summary['order_id'] ?? ''));
        $baseOrderId = $this->stripReturnOrderIdSuffix($sourceOrderLineId);
        $returnCount = max(1, (int) ($relationalRow->return_count ?? $summary['return_count'] ?? 1));
        $processedOrderId = $this->buildReturnProcessedOrderId($baseOrderId, $returnCount);

        $soldListingStatus = trim((string) ($relationalRow->marketplace_listing_status ?? $summary['marketplace_listing_status'] ?? ''));
        $soldListedAt = (string) ($relationalRow->marketplace_listed_at ?? $summary['marketplace_listed_at'] ?? '');
        $soldListedType = (string) ($relationalRow->marketplace_listed_type ?? $summary['marketplace_listed_type'] ?? '');

        $summaryBefore = [
            'returned' => (int) ($relationalRow->returned ?? 1),
            'returned_date' => (string) ($relationalRow->returned_date ?? ''),
            'return_count' => $returnCount,
            'order_id' => $sourceOrderLineId,
            'marketplace_listing_status' => $soldListingStatus,
        ];

        $processedSummaryPayload = $this->buildProcessedReturnSummaryPayload(
            $relationalRow,
            $summary,
            $processedOrderId,
            $processedStamp,
            $processedBy,
            $returnCount,
        );

        $this->restoreSoldRowAfterReturnPush((int) $relationalRow->id, $baseOrderId);
        $this->insertOrUpdateProcessedReturnSummaryRow($order, $relationalRow, $processedSummaryPayload);

        if ($rowRef === null) {
            $rowRef = $this->findMarketplaceSummaryRowRef($devices, $lookupSerial, strtolower($baseOrderId));
        }

        if ($rowRef !== null) {
            $originalSummary = $this->readMarketplaceSummaryRow($devices, $rowRef);
            $originalSummary['returned'] = 0;
            $originalSummary['returned_date'] = '';
            $originalSummary['order_id'] = $baseOrderId;
            $originalSummary['returns_next_step'] = '';
            $originalSummary['returns_notes'] = '';
            if ($soldListingStatus !== '') {
                $originalSummary['marketplace_listing_status'] = $soldListingStatus;
            }
            if ($soldListedAt !== '') {
                $originalSummary['marketplace_listed_at'] = $soldListedAt;
            }
            if ($soldListedType !== '') {
                $originalSummary['marketplace_listed_type'] = $soldListedType;
            }
            $this->writeMarketplaceSummaryRow($devices, $rowRef, $originalSummary);

            $inventoryDetail['devices'] = $devices;
            $payload['inventory_detail'] = $inventoryDetail;
            $order->crm_payload_json = $payload;
            $order->save();
        }

        ActivityLogger::record(
            'order.returns_summary_row_returned_to_processed',
            'erp_order',
            (int) $order->id,
            [
                'source_order_id' => (string) ($order->source_order_id ?? ''),
                'serial_number' => (string) ($summary['serial_number'] ?? $relationalRow->serial_number ?? ''),
                'order_id' => $baseOrderId,
                'processed_order_id' => $processedOrderId,
                'before' => $summaryBefore,
                'after' => [
                    'sold_order_id' => $baseOrderId,
                    'processed_order_id' => $processedOrderId,
                    'returned' => 0,
                    'marketplace_listing_status' => $soldListingStatus,
                    'marketplace_processed_at' => $processedStamp,
                ],
            ],
            $request,
            $user->id,
        );

        return response()->json([
            'status' => 'ok',
            'data' => [
                'returns_return_to_processed' => true,
                'serial_number' => (string) ($summary['serial_number'] ?? $relationalRow->serial_number ?? ''),
                'order_id' => $baseOrderId,
                'processed_order_id' => $processedOrderId,
            ],
        ]);
    }

    private function stripReturnOrderIdSuffix(string $orderId): string
    {
        $trimmed = trim($orderId);
        if ($trimmed === '') {
            return '';
        }

        return preg_replace('/-R\d+$/i', '', $trimmed) ?? $trimmed;
    }

    private function buildReturnProcessedOrderId(string $baseOrderId, int $returnCount): string
    {
        return $baseOrderId.'-R'.max(1, $returnCount);
    }

    private function restoreSoldRowAfterReturnPush(int $rowId, string $baseOrderId): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        $payload = [
            'returned' => 0,
            'returned_date' => null,
            'order_id' => $baseOrderId,
            'updated_at' => now(),
        ];

        if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_next_step')) {
            $payload['returns_next_step'] = null;
        }
        if (Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_notes')) {
            $payload['returns_notes'] = null;
        }

        DB::table('erp_order_inventory_summary_rows')->where('id', $rowId)->update($payload);
    }

    /**
     * @param  array<string, mixed>  $sourceSummary
     * @return array<string, mixed>
     */
    private function buildProcessedReturnSummaryPayload(
        object $relationalRow,
        array $sourceSummary,
        string $processedOrderId,
        string $processedStamp,
        string $processedBy,
        int $returnCount,
    ): array {
        $payload = $sourceSummary !== [] ? $sourceSummary : [];
        foreach ((array) $relationalRow as $key => $value) {
            if ($key === 'id' || is_array($value)) {
                continue;
            }
            if (! array_key_exists($key, $payload) || trim((string) ($payload[$key] ?? '')) === '') {
                $payload[$key] = $value;
            }
        }

        $returnsNextStep = trim((string) ($relationalRow->returns_next_step ?? $payload['returns_next_step'] ?? ''));
        $returnsNotes = trim((string) ($relationalRow->returns_notes ?? $payload['returns_notes'] ?? ''));

        $payload['order_id'] = $processedOrderId;
        $payload['returned'] = 0;
        $payload['returned_date'] = '';
        $payload['return_count'] = max(1, $returnCount);
        $payload['marketplace_listing_status'] = '';
        $payload['marketplace_listed_at'] = '';
        $payload['marketplace_shipment_id'] = '';
        $payload['marketplace_shipment_date'] = '';
        $payload['marketplace_processed_at'] = $processedStamp;
        $payload['marketplace_processed_by'] = $processedBy;
        $payload['pulled'] = 0;
        $payload['lost'] = 0;

        if ($returnsNextStep !== '') {
            $payload['next_step'] = $returnsNextStep;
            $payload['returns_next_step'] = $returnsNextStep;
        }
        if ($returnsNotes !== '') {
            $payload['notes'] = $returnsNotes;
            $payload['returns_notes'] = $returnsNotes;
        }

        return $payload;
    }

    /**
     * @param  array<string, mixed>  $processedSummary
     */
    private function insertOrUpdateProcessedReturnSummaryRow(
        ErpOrder $order,
        object $sourceRow,
        array $processedSummary,
    ): void {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        $processedOrderId = trim((string) ($processedSummary['order_id'] ?? ''));
        if ($processedOrderId === '') {
            return;
        }

        $normalized = strtolower($processedOrderId);
        $existing = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $order->id)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->whereRaw('LOWER(order_id) = ?', [$normalized])
            ->first();

        $now = now();
        $payload = $this->relationalSummaryRowToInsertPayload($order, $sourceRow, $processedSummary, $now);

        if ($existing) {
            unset($payload['created_at'], $payload['row_index']);
            DB::table('erp_order_inventory_summary_rows')->where('id', (int) $existing->id)->update($payload);

            return;
        }

        $nextIndex = (int) DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $order->id)
            ->max('row_index');
        $payload['row_index'] = $nextIndex + 1;
        $payload['created_at'] = $now;
        DB::table('erp_order_inventory_summary_rows')->insert($payload);
    }

    /**
     * @param  array<string, mixed>  $processedSummary
     * @return array<string, mixed>
     */
    private function relationalSummaryRowToInsertPayload(
        ErpOrder $order,
        object $sourceRow,
        array $processedSummary,
        \DateTimeInterface $now,
    ): array {
        $source = (array) $sourceRow;
        unset($source['id']);

        $payload = [];
        foreach ($source as $column => $value) {
            if (in_array($column, self::SUMMARY_ROW_GENERATED_COLUMNS, true)) {
                continue;
            }
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', (string) $column)) {
                continue;
            }
            $payload[$column] = $value;
        }

        $payload['erp_order_id'] = $order->id;
        $payload['company_id'] = $order->company_id;
        $payload['source_order_id'] = $source['source_order_id'] ?? $order->source_order_id;
        $payload['source_kind'] = $source['source_kind'] ?? 'summary_table';
        $payload['updated_at'] = $now;

        foreach ($processedSummary as $column => $value) {
            if (in_array($column, self::SUMMARY_ROW_GENERATED_COLUMNS, true)) {
                continue;
            }
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', (string) $column)) {
                continue;
            }
            if ($column === 'data_wipe_enabled') {
                $payload[$column] = $value ? 1 : 0;
            } elseif (in_array($column, ['returned', 'pulled', 'lost'], true)) {
                $payload[$column] = (int) (bool) $value;
            } elseif (in_array($column, ['return_count'], true)) {
                $payload[$column] = max(0, (int) $value);
            } elseif (in_array($column, ['returned_date', 'marketplace_shipment_date', 'pk_date', 'data_wipe_calendar'], true)) {
                $payload[$column] = trim((string) $value) !== '' ? $value : null;
            } elseif (in_array($column, ['marketplace_listing_status', 'marketplace_listed_at', 'returns_next_step', 'returns_notes'], true)) {
                $payload[$column] = trim((string) $value) !== '' ? $value : null;
            } else {
                $payload[$column] = is_scalar($value) || $value === null ? $value : (string) $value;
            }
        }

        foreach (self::SUMMARY_ROW_GENERATED_COLUMNS as $column) {
            unset($payload[$column]);
        }

        return $payload;
    }

    /**
     * @param  array<int, mixed>  $devices
     */
    private function appendMarketplaceSummaryRow(array &$devices, int $deviceIndex, array $newSummary): void
    {
        $device = (array) ($devices[$deviceIndex] ?? []);
        $summaries = $device['summaries'] ?? null;
        if (is_array($summaries) && $summaries !== []) {
            $summaries[] = $newSummary;
            $device['summaries'] = $summaries;
        } elseif (isset($device['summary']) && is_array($device['summary']) && $device['summary'] !== []) {
            $device['summaries'] = [$device['summary'], $newSummary];
            unset($device['summary']);
        } else {
            $device['summaries'] = [$newSummary];
        }
        $devices[$deviceIndex] = $device;
    }

    /**
     * @param  array<int, mixed>  $devices
     */
    private function crmPayloadHasSummaryOrderId(array $devices, string $orderId): bool
    {
        $needle = strtolower(trim($orderId));
        if ($needle === '') {
            return false;
        }

        foreach ($devices as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            $summaryRows = is_array($summaries) && $summaries !== []
                ? $summaries
                : [($device['summary'] ?? [])];
            foreach ($summaryRows as $summary) {
                if (! is_array($summary)) {
                    continue;
                }
                if (strtolower(trim((string) ($summary['order_id'] ?? ''))) === $needle) {
                    return true;
                }
            }
        }

        return false;
    }

    private function stampAllMarketplaceSummaryRowsPushed(ErpOrder $order, \DateTimeInterface $pushedAt, ?User $user): void
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);
        if ($devices === []) {
            return;
        }

        $pushedIso = $pushedAt->format(\DateTimeInterface::ATOM);
        $pushedBy = (string) ($user?->name ?? $user?->email ?? 'User #'.($user?->id ?? 0));
        $devices = $this->mapMarketplaceSummaryRows($devices, function (array $summary, array $device) use ($order, $pushedIso, $pushedBy) {
            if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) !== '') {
                return $summary;
            }
            $inventoryType = trim((string) ($summary['device_type'] ?? $device['inventory_type'] ?? ''));
            $dataClassification = MarketplaceServiceExclusion::resolveRowDataClassification(
                $inventoryType,
                (string) ($device['inventory_type'] ?? ''),
                isset($summary['data_classification']) ? (string) $summary['data_classification'] : null,
            );
            if (MarketplaceServiceExclusion::rowExcludedFromMarketplace(
                $order,
                $inventoryType,
                (string) ($device['inventory_type'] ?? ''),
                $dataClassification,
            )) {
                return $summary;
            }
            $summary['marketplace_pushed_at'] = $pushedIso;
            $summary['marketplace_pushed_by'] = $pushedBy;

            return $summary;
        });

        $inventoryDetail['devices'] = $devices;
        $payload['inventory_detail'] = $inventoryDetail;
        $order->crm_payload_json = $payload;
        $order->save();
    }

    /**
     * @param  array<int, mixed>  $devices
     */
    private function devicesHaveRowLevelMarketplacePushStamps(array $devices): bool
    {
        foreach ($devices as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            if (is_array($summaries) && $summaries !== []) {
                foreach ($summaries as $summary) {
                    if (! is_array($summary)) {
                        continue;
                    }
                    if (trim((string) ($summary['marketplace_pushed_at'] ?? '')) !== '') {
                        return true;
                    }
                }
            } elseif (isset($device['summary']) && is_array($device['summary'])) {
                if (trim((string) ($device['summary']['marketplace_pushed_at'] ?? '')) !== '') {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * @param  array<int, mixed>  $devices
     * @param  callable(array<string, mixed>, array<string, mixed>): array<string, mixed>  $mapper
     * @return array<int, mixed>
     */
    private function mapMarketplaceSummaryRows(array $devices, callable $mapper): array
    {
        foreach ($devices as $deviceIndex => $device) {
            if (! is_array($device)) {
                continue;
            }
            $deviceRecord = $device;
            $summaries = $device['summaries'] ?? null;
            if (is_array($summaries) && $summaries !== []) {
                foreach ($summaries as $summaryIndex => $summary) {
                    if (! is_array($summary)) {
                        continue;
                    }
                    $summaries[$summaryIndex] = $mapper($summary, $deviceRecord);
                }
                $device['summaries'] = $summaries;
            } elseif (isset($device['summary']) && is_array($device['summary'])) {
                $device['summary'] = $mapper((array) $device['summary'], $deviceRecord);
            }
            $devices[$deviceIndex] = $device;
        }

        return $devices;
    }

    /**
     * @param  array<int, mixed>  $devices
     * @return array{device:int,summary:int|null,mode:'summary'|'summaries'}|null
     */
    private function findMarketplaceSummaryRowRef(array $devices, string $serial, string $orderId): ?array
    {
        foreach ($devices as $deviceIndex => $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            if (is_array($summaries) && $summaries !== []) {
                foreach ($summaries as $summaryIndex => $summary) {
                    if (! is_array($summary)) {
                        continue;
                    }
                    if ($this->marketplaceSummaryRowMatches($summary, $serial, $orderId)) {
                        return [
                            'device' => (int) $deviceIndex,
                            'summary' => (int) $summaryIndex,
                            'mode' => 'summaries',
                        ];
                    }
                }

                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            if ($summary !== [] && $this->marketplaceSummaryRowMatches($summary, $serial, $orderId)) {
                return [
                    'device' => (int) $deviceIndex,
                    'summary' => null,
                    'mode' => 'summary',
                ];
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $summary
     */
    private function marketplaceSummaryRowMatches(array $summary, string $serial, string $orderId): bool
    {
        $summarySerial = strtolower(trim((string) ($summary['serial_number'] ?? '')));
        $summaryOrderId = strtolower(trim((string) ($summary['order_id'] ?? '')));

        if ($orderId !== '') {
            if ($summaryOrderId === $orderId) {
                return true;
            }

            if ($summaryOrderId !== '') {
                return false;
            }
        }

        if ($serial !== '' && $summarySerial === $serial) {
            return true;
        }

        if ($orderId !== '' && $summaryOrderId !== '') {
            return $summaryOrderId === $orderId
                || str_ends_with($summaryOrderId, $orderId)
                || str_ends_with($orderId, $summaryOrderId);
        }

        return false;
    }

    /**
     * @param  array<int, mixed>  $devices
     * @param  array{device:int,summary:int|null,mode:'summary'|'summaries'}  $rowRef
     * @return array<string, mixed>
     */
    private function readMarketplaceSummaryRow(array $devices, array $rowRef): array
    {
        $device = (array) ($devices[$rowRef['device']] ?? []);
        if ($rowRef['mode'] === 'summaries' && $rowRef['summary'] !== null) {
            return (array) (($device['summaries'][$rowRef['summary']] ?? []));
        }

        return (array) ($device['summary'] ?? []);
    }

    /**
     * @param  array<int, mixed>  $devices
     * @param  array{device:int,summary:int|null,mode:'summary'|'summaries'}  $rowRef
     * @param  array<string, mixed>  $summary
     */
    private function writeMarketplaceSummaryRow(array &$devices, array $rowRef, array $summary): void
    {
        $device = (array) ($devices[$rowRef['device']] ?? []);
        if ($rowRef['mode'] === 'summaries' && $rowRef['summary'] !== null) {
            $summaries = (array) ($device['summaries'] ?? []);
            $summaries[$rowRef['summary']] = $summary;
            $device['summaries'] = $summaries;
        } else {
            $device['summary'] = $summary;
        }
        $devices[$rowRef['device']] = $device;
    }

    /**
     * @param  array<string, mixed>  $summary
     */
    private function persistRelationalMarketplaceSummaryRow(ErpOrder $order, array $summary): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        $serial = strtolower(trim((string) ($summary['serial_number'] ?? '')));
        $orderLineId = strtolower(trim((string) ($summary['order_id'] ?? '')));
        if ($serial === '' && $orderLineId === '') {
            return;
        }

        $row = $this->relationalSummaryRowQuery($order->id, $serial, $orderLineId)->first();
        if (! $row) {
            return;
        }

        $payload = ['updated_at' => now()];
        $columns = [
            'pk_status',
            'pk_date',
            'asin',
            'pk_team_notes',
            'marketplace_pushed_at',
            'marketplace_pushed_by',
            'marketplace_processed_at',
            'marketplace_processed_by',
            'marketplace_shipment_id',
            'marketplace_shipment_date',
            'marketplace_listing_status',
            'marketplace_listed_type',
            'marketplace_listed_at',
            'marketplace_unlist_reason',
            'marketplace_unlisted_at',
            'pulled',
            'lost',
            'next_step',
            'notes',
        ];

        foreach ($columns as $column) {
            if (! Schema::hasColumn('erp_order_inventory_summary_rows', $column)) {
                continue;
            }
            if (! array_key_exists($column, $summary)) {
                continue;
            }
            $value = $summary[$column];
            if (in_array($column, ['pulled', 'lost'], true)) {
                $payload[$column] = (int) (bool) $value;
            } elseif (in_array($column, ['marketplace_pushed_at', 'marketplace_processed_at', 'marketplace_listed_at', 'marketplace_unlisted_at'], true)) {
                $payload[$column] = $this->nullableSummaryTimestamp($value);
            } elseif (in_array($column, ['marketplace_shipment_date', 'pk_date'], true)) {
                $payload[$column] = $this->normalizeMarketplaceShipmentDate($value);
            } elseif (in_array($column, [
                'marketplace_pushed_by',
                'marketplace_processed_by',
                'marketplace_shipment_id',
                'marketplace_listed_type',
                'marketplace_listing_status',
                'marketplace_unlist_reason',
            ], true)) {
                $payload[$column] = $this->nullableSummaryString($value);
            } else {
                $payload[$column] = is_scalar($value) || $value === null ? $value : (string) $value;
            }
        }

        if (count($payload) === 1) {
            return;
        }

        DB::table('erp_order_inventory_summary_rows')->where('id', (int) $row->id)->update($payload);
    }

    /**
     * @param  array<string, mixed>  $summary
     */
    private function dispatchMarketplaceUnlistedNotification(ErpOrder $order, array $summary): void
    {
        $lineOrderId = trim((string) ($summary['order_id'] ?? ''));
        $unlistReason = trim((string) ($summary['marketplace_unlist_reason'] ?? ''));
        if ($unlistReason === '') {
            return;
        }

        $summaryRowId = null;
        if (Schema::hasTable('erp_order_inventory_summary_rows')) {
            $serial = strtolower(trim((string) ($summary['serial_number'] ?? '')));
            $orderLineId = strtolower($lineOrderId);
            if ($serial !== '' || $orderLineId !== '') {
                $row = $this->relationalSummaryRowQuery($order->id, $serial, $orderLineId)->first();
                if ($row) {
                    $summaryRowId = (int) $row->id;
                }
            }
        }

        $this->notificationScanner->notifyMarketplaceItemUnlisted(
            $order,
            $lineOrderId,
            $unlistReason,
            $summaryRowId,
        );
    }

    private function findRelationalSummaryRow(int $erpOrderId, string $serial, string $orderId): ?object
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return null;
        }

        return $this->relationalSummaryRowQuery($erpOrderId, $serial, $orderId)->first();
    }

    private function relationalSummaryRowQuery(int $erpOrderId, string $serial, string $orderId)
    {
        $query = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $erpOrderId)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary']);

        if ($orderId !== '') {
            $query->whereRaw('LOWER(order_id) = ?', [$orderId]);
        } elseif ($serial !== '') {
            $query->whereRaw('LOWER(serial_number) = ?', [$serial]);
        }

        return $query;
    }

    /**
     * @param  array<int, mixed>  $devices
     * @return array{device:int,summary:int|null,mode:'summary'|'summaries'}|null
     */
    private function ensureCrmSummaryRowFromRelational(array &$devices, object $relationalRow): ?array
    {
        $orderLineId = strtolower(trim((string) ($relationalRow->order_id ?? '')));
        if (MarketplaceReturnProcessing::isReturnProcessingOrderId($orderLineId)) {
            return null;
        }

        $serial = strtolower(trim((string) ($relationalRow->serial_number ?? '')));
        $existing = $this->findMarketplaceSummaryRowRef($devices, $serial, $orderLineId);
        if ($existing !== null) {
            return $existing;
        }

        $deviceIndex = $this->findDeviceIndexForSerial($devices, $serial);
        if ($deviceIndex === null) {
            return null;
        }

        $this->appendMarketplaceSummaryRow($devices, $deviceIndex, $this->relationalRowToSummaryArray($relationalRow));

        return $this->findMarketplaceSummaryRowRef($devices, $serial, $orderLineId);
    }

    /**
     * @param  array<int, mixed>  $devices
     */
    private function findDeviceIndexForSerial(array $devices, string $serial): ?int
    {
        $needle = strtolower(trim($serial));
        if ($needle === '') {
            return $devices !== [] ? 0 : null;
        }

        foreach ($devices as $deviceIndex => $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            $summaryRows = is_array($summaries) && $summaries !== []
                ? $summaries
                : [($device['summary'] ?? [])];
            foreach ($summaryRows as $summary) {
                if (! is_array($summary)) {
                    continue;
                }
                if (strtolower(trim((string) ($summary['serial_number'] ?? ''))) === $needle) {
                    return (int) $deviceIndex;
                }
            }
        }

        return $devices !== [] ? 0 : null;
    }

    /**
     * @return array<string, mixed>
     */
    private function relationalRowToSummaryArray(object $relationalRow): array
    {
        $summary = [];
        foreach ((array) $relationalRow as $column => $value) {
            if (in_array($column, ['id', ...self::SUMMARY_ROW_GENERATED_COLUMNS], true)) {
                continue;
            }
            if (is_scalar($value) || $value === null) {
                $summary[$column] = $value;
            }
        }

        return $summary;
    }

    private function summaryRowIsReturned(ErpOrder $order, string $serial, string $orderId): bool
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')
            || ! Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')) {
            return false;
        }

        return $this->returnedSummaryRowQuery($order->id, $serial, $orderId)->exists();
    }

    /**
     * @param  array<string, mixed>  $updates
     */
    private function persistReturnsSummaryRowFields(ErpOrder $order, string $serial, string $orderId, array $updates): void
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        $payload = ['updated_at' => now()];
        $allowed = [
            'device_type',
            'location',
            'part_number',
            'serial_number',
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
            ...SummaryTestResultFields::KEYS,
            'returns_next_step',
            'returns_notes',
        ];
        foreach ($allowed as $column) {
            if (! array_key_exists($column, $updates) || ! Schema::hasColumn('erp_order_inventory_summary_rows', $column)) {
                continue;
            }
            $value = $updates[$column];
            if ($column === 'data_wipe_enabled') {
                $payload[$column] = $value ? 1 : 0;
            } else {
                $payload[$column] = is_string($value) ? $value : (string) $value;
            }
        }

        if (count($payload) === 1) {
            return;
        }

        $this->returnedSummaryRowQuery($order->id, $serial, $orderId)->update($payload);
    }

    /**
     * @return array<string, mixed>
     */
    private function readReturnedSummaryRowFields(ErpOrder $order, string $serial, string $orderId): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $columns = [
            'order_id',
            'device_type',
            'location',
            'part_number',
            'serial_number',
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
            ...SummaryTestResultFields::KEYS,
            'returns_next_step',
            'returns_notes',
            'return_count',
        ];
        $select = array_values(array_filter(
            $columns,
            static fn (string $column) => Schema::hasColumn('erp_order_inventory_summary_rows', $column),
        ));

        $row = $this->returnedSummaryRowQuery($order->id, $serial, $orderId)
            ->select($select)
            ->first();

        if (! $row) {
            return [];
        }

        $out = [];
        foreach ($select as $column) {
            $value = $row->{$column} ?? null;
            if ($column === 'data_wipe_enabled') {
                $out[$column] = (bool) $value;
            } elseif ($column === 'return_count') {
                $out[$column] = (int) ($value ?? 0);
            } else {
                $out[$column] = $value === null ? '' : (string) $value;
            }
        }

        return $out;
    }

    private function returnedSummaryRowQuery(int $erpOrderId, string $serial, string $orderId)
    {
        $query = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $erpOrderId)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->where('returned', 1);

        if ($serial !== '') {
            $query->whereRaw('LOWER(serial_number) = ?', [$serial]);
        } elseif ($orderId !== '') {
            $query->where(function ($builder) use ($orderId) {
                $builder->whereRaw('LOWER(order_id) = ?', [$orderId])
                    ->orWhereRaw('LOWER(order_id) LIKE ?', ['%'.$orderId]);
            });
        }

        return $query;
    }

    public function update(Request $request, ErpOrder $order)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'title' => ['nullable', 'string'],
                'type_of_equipment' => ['nullable', 'string'],
                'quantity' => ['nullable', 'string'],
                'estimate_value' => ['nullable', 'numeric'],
                'pickup_cost' => ['nullable', 'numeric'],
                'pickup_cost_status' => ['nullable', 'string'],
                'status' => ['nullable', 'string', Rule::in(ErpOrderStatus::values())],
                'statuses' => ['nullable', 'array'],
                'statuses.*' => ['string', Rule::in(ErpOrderStatus::values())],
                'current_statuses' => ['nullable', 'array'],
                'current_statuses.*' => ['nullable', 'string', Rule::in(ErpOrderStatus::values())],
                'qualify_status' => ['nullable', 'string'],
                'pickup_date' => ['nullable', 'date'],
                'start_date' => ['nullable', 'date'],
                'pickup_address_id' => ['nullable', 'integer'],
                'pickup_inbound_source' => ['nullable', 'string', Rule::in(['pallets', 'bins'])],
                'pickup_inbound_count' => ['nullable', 'integer', 'min:0', 'max:999999'],
                'pickup_total_weight_lbs' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
                'summary' => ['nullable', 'string'],
                'notes' => ['nullable', 'string'],
                'message' => ['nullable', 'string'],
                'services' => ['nullable', 'array'],
                'services.*' => ['string'],
                'serialization_services' => ['nullable', 'array'],
                'serialization_services.*' => ['string'],
                'record_services_selection_update' => ['nullable', 'boolean'],
                'lock_services_selection' => ['nullable', 'boolean'],
                'complete_serialization' => ['nullable', 'boolean'],
                'lock_rough_summary' => ['nullable', 'boolean'],
                'lock_summary_table' => ['nullable', 'boolean'],
                'unlock_rough_summary' => ['nullable', 'boolean'],
                'unlock_summary_table' => ['nullable', 'boolean'],
                'summary_row_baselines' => ['nullable', 'array'],
                'summary_row_deleted_keys' => ['nullable', 'array'],
                'summary_row_deleted_keys.*' => ['string'],
                'devices' => ['nullable', 'array'],
                'devices.*.order_seq' => ['nullable', 'string'],
                'devices.*.category' => ['nullable', 'string'],
                'devices.*.device_name' => ['nullable', 'string'],
                'devices.*.serial_number' => ['nullable', 'string'],
                'devices.*.count' => ['nullable', 'integer'],
                'devices.*.notes' => ['nullable', 'string'],
                'inventory_detail' => ['nullable', 'array'],
                'inventory_detail.pickup_by' => ['nullable', 'string', 'max:120'],
                'inventory_detail.tracking_number' => ['nullable', 'string', 'max:120'],
                'inventory_detail.account_manager' => ['nullable', 'string', 'max:120'],
                'inventory_detail.delivered_date' => ['nullable', 'date'],
                'inventory_detail.delivery_date' => ['nullable', 'date'],
                'inventory_detail.bol' => ['nullable', 'string'],
                'inventory_detail.summary' => ['nullable', 'array'],
                'inventory_detail.summary.order_id' => ['nullable', 'string'],
                'inventory_detail.summary.location' => ['nullable', 'string'],
                'inventory_detail.summary.part_number' => ['nullable', 'string'],
                'inventory_detail.summary.device_type' => ['nullable', 'string'],
                'inventory_detail.summary.serial_number' => ['nullable', 'string'],
                'inventory_detail.summary.model_type' => ['nullable', 'string'],
                'inventory_detail.summary.processor' => ['nullable', 'string'],
                'inventory_detail.summary.gpu' => ['nullable', 'string'],
                'inventory_detail.summary.ram' => ['nullable', 'string'],
                'inventory_detail.summary.storage' => ['nullable', 'string'],
                'inventory_detail.summary.os' => ['nullable', 'string'],
                'inventory_detail.summary.battery_health' => ['nullable', 'string'],
                'inventory_detail.summary.display' => ['nullable', 'string'],
                'inventory_detail.summary.touch' => ['nullable', 'string'],
                'inventory_detail.summary.cosmetic_condition_grade' => ['nullable', 'string'],
                'inventory_detail.summary.notes' => ['nullable', 'string'],
                'inventory_detail.summary.data_wipe_enabled' => ['nullable', 'boolean'],
                'inventory_detail.summary.data_wipe_calendar' => ['nullable', 'string', 'max:64'],
                'inventory_detail.summary.erasure_method_1' => ['nullable', 'string', 'max:255'],
                'inventory_detail.summary.erasure_result_1' => ['nullable', 'string', 'max:255'],
                'inventory_detail.summary.hdd_model' => ['nullable', 'string'],
                'inventory_detail.summary.hdd_serial_number' => ['nullable', 'string'],
                'inventory_detail.summary.secondary_hdd_model' => ['nullable', 'string'],
                'inventory_detail.summary.secondary_hdd_serial_number' => ['nullable', 'string'],
                'inventory_detail.summary.cmos_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.speaker_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.lcd_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.keyboard_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.touchpad_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.wifi_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.battery_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.webcam_test_result' => ['nullable', 'string'],
                'inventory_detail.summary.next_step' => ['nullable', 'string'],
                'inventory_detail.devices' => ['nullable', 'array'],
                'inventory_detail.devices.*.inventory_type' => ['nullable', 'string'],
                'inventory_detail.devices.*.inventory_number' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary' => ['nullable', 'array'],
                'inventory_detail.devices.*.summary.order_id' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.location' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.part_number' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.device_type' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.serial_number' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.model_type' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.processor' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.gpu' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.ram' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.storage' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.os' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.battery_health' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.display' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.touch' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.cosmetic_condition_grade' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.notes' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.data_wipe_enabled' => ['nullable', 'boolean'],
                'inventory_detail.devices.*.summary.data_wipe_calendar' => ['nullable', 'string', 'max:64'],
                'inventory_detail.devices.*.summary.erasure_method_1' => ['nullable', 'string', 'max:255'],
                'inventory_detail.devices.*.summary.erasure_result_1' => ['nullable', 'string', 'max:255'],
                'inventory_detail.devices.*.summary.hdd_model' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.hdd_serial_number' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.secondary_hdd_model' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.secondary_hdd_serial_number' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.cmos_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.speaker_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.lcd_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.keyboard_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.touchpad_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.wifi_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.battery_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.webcam_test_result' => ['nullable', 'string'],
                'inventory_detail.devices.*.summary.next_step' => ['nullable', 'string'],
                'inventory_detail.certificates' => ['nullable', 'array'],
                'inventory_detail.certificates.*' => ['nullable'],
                'inventory_detail.summary_layout' => ['nullable', 'string'],
                'inventory_detail.simple_summary' => ['nullable', 'array'],
                'inventory_detail.simple_summary.*' => ['nullable', 'array'],
                'inventory_detail.simple_summary.*.order_number' => ['nullable', 'string'],
                'inventory_detail.simple_summary.*.device_type' => ['nullable', 'string'],
                'inventory_detail.simple_summary.*.count' => ['nullable', 'string'],
                'inventory_detail.simple_summary.*.weight_lbs' => ['nullable', 'string'],
                'inventory_detail.rough_summary' => ['nullable', 'array'],
                'inventory_detail.rough_summary.weight_mode' => ['nullable', 'string'],
                'inventory_detail.rough_summary.lines' => ['nullable', 'array'],
                'inventory_detail.rough_summary.lines.*' => ['nullable', 'array'],
                'inventory_detail.rough_summary.lines.*.device_type' => ['nullable', 'string'],
                'inventory_detail.rough_summary.lines.*.count' => ['nullable', 'string', 'max:40', 'regex:/^\d{1,5}(?:\s*[A-Za-z][A-Za-z\s-]*)?$/i'],
                'inventory_detail.rough_summary.lines.*.weight_lbs' => ['nullable', 'string'],
                'inventory_detail.rough_summary.lines.*.weight_mode' => ['nullable', 'string'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();

        $scopeError = $this->enforceLimitedOrderPatchScope($request, $data);
        if ($scopeError !== null) {
            return $scopeError;
        }

        $statusPermissionError = $this->enforceStatusUpdatePermissions($request, $order, $data);
        if ($statusPermissionError !== null) {
            return $statusPermissionError;
        }

        $sortingCompleteError = $this->enforceSortingCompleteRoughWeightLocked($order, $data);
        if ($sortingCompleteError !== null) {
            return $sortingCompleteError;
        }

        $pickupDigitsError = $this->validateErpOptionalPickupPlainNumberInputs($request);
        if ($pickupDigitsError !== null) {
            return $pickupDigitsError;
        }

        if (array_key_exists('pickup_address_id', $data) && (int) ($data['pickup_address_id'] ?? 0) > 0) {
            $belongs = DB::table('company_addresses')
                ->where('id', (int) $data['pickup_address_id'])
                ->where('company_id', $order->company_id)
                ->exists();
            if (! $belongs) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Pickup address does not belong to this company.',
                ], 422);
            }
        }

        $incomingInventoryDetail = (array) ($data['inventory_detail'] ?? []);
        $existingInventoryDetailForPickup = (array) data_get($order->crm_payload_json, 'inventory_detail', []);
        $pickupBySync = app(PickupBySyncService::class);
        $pickupValidationError = $pickupBySync->validateInventoryDetailPickupFields(
            $incomingInventoryDetail,
            $existingInventoryDetailForPickup,
        );
        if ($pickupValidationError !== null) {
            return response()->json([
                'status' => 'error',
                'message' => $pickupValidationError,
            ], 422);
        }
        $shouldSyncAccountManager = array_key_exists('account_manager', $incomingInventoryDetail);
        $actingUser = $request->user();
        $isSuperAdmin = $actingUser instanceof User && $actingUser->isSuperAdmin();
        $lockServicesSelection = ! empty($data['lock_services_selection']);
        $existingManualForLock = (array) data_get($order->crm_payload_json, 'manual', []);
        $existingServicesSelectionLocked = $this->servicesSelectionIsLocked($existingManualForLock);
        // Inventory / pickup saves may still include services in the body; ignore them once locked.
        if ($existingServicesSelectionLocked && ! $lockServicesSelection && ! $isSuperAdmin) {
            unset($data['services'], $data['serialization_services']);
        }
        $recordServicesSelectionUpdate = ! empty($data['record_services_selection_update'])
            || array_key_exists('services', $data)
            || array_key_exists('serialization_services', $data);
        if ($lockServicesSelection) {
            if ($existingServicesSelectionLocked && ! $isSuperAdmin) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Services are already locked for this order.',
                ], 422);
            }
            $lockServices = collect((array) ($data['services'] ?? data_get($order->crm_payload_json, 'manual.services', [])))
                ->map(fn ($s) => trim((string) $s))
                ->filter()
                ->values()
                ->all();
            $lockSerializationServices = collect(
                (array) ($data['serialization_services'] ?? data_get($order->crm_payload_json, 'manual.serialization_services', [])),
            )
                ->map(fn ($s) => trim((string) $s))
                ->filter()
                ->values()
                ->all();
            if (in_array('Summary Only', $lockSerializationServices, true)) {
                $lockSerializationServices = ['Summary Only'];
            }
            if ($lockServices === [] && $lockSerializationServices === []) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Select at least one service or inbound asset processing service before locking.',
                ], 422);
            }
        }
        $lockSummaryTable = ! empty($data['lock_summary_table']);
        $lockRoughSummary = ! empty($data['lock_rough_summary']);
        $unlockSummaryTable = ! empty($data['unlock_summary_table']);
        $unlockRoughSummary = ! empty($data['unlock_rough_summary']);
        if (($lockSummaryTable && $unlockSummaryTable) || ($lockRoughSummary && $unlockRoughSummary)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Choose either lock or unlock, not both.',
            ], 422);
        }
        if (($unlockSummaryTable || $unlockRoughSummary) && ! $isSuperAdmin) {
            return response()->json([
                'status' => 'error',
                'message' => 'Only Super Admin can unlock order tables.',
            ], 403);
        }
        $roughCompleteSerialization = ! empty($data['complete_serialization']);
        $completeSerialization = $roughCompleteSerialization || $lockSummaryTable;
        if ($roughCompleteSerialization || $lockRoughSummary) {
            $existingInventoryDetailForRough = (array) data_get($order->crm_payload_json, 'inventory_detail', []);
            $existingRoughNormalized = $this->roughSummaryWithLockFallback($order, $existingInventoryDetailForRough);
            $existingRoughLocked = trim((string) ($existingRoughNormalized['locked_at'] ?? '')) !== '';
            if (! $existingRoughLocked) {
                $roughCandidate = array_key_exists('rough_summary', $incomingInventoryDetail)
                    ? $this->normalizeRoughSummary((array) ($incomingInventoryDetail['rough_summary'] ?? []))
                    : $existingRoughNormalized;
                if (! $this->roughSummaryHasValidLines($roughCandidate)) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Add at least one complete rough weight line (device type, count, and weight) before completing serialization.',
                    ], 422);
                }
            }
        }
        if ($lockSummaryTable) {
            $layout = trim((string) ($incomingInventoryDetail['summary_layout'] ?? ''));
            if ($layout === '') {
                $layout = trim((string) data_get($order->crm_payload_json, 'inventory_detail.summary_layout', ''));
            }
            if (! $this->summaryTableHasContent($incomingInventoryDetail, $layout)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Add at least one complete summary table row before locking.',
                ], 422);
            }
        }
        if (array_key_exists('current_statuses', $data) && is_array($data['current_statuses'])) {
            $requestedItad = trim((string) ($data['current_statuses'][ErpOrderStatusService::TRACK_ITAD_SERIALIZATION] ?? ''));
            if ($requestedItad === ErpOrderStatus::ItadSerializationCompleted->value && empty($data['lock_summary_table'])) {
                $existingInventoryDetailForItad = (array) data_get($order->crm_payload_json, 'inventory_detail', []);
                $summaryLockForItad = $this->summaryTableLockFromOrder($order, $existingInventoryDetailForItad);
                $summaryLockedForItad = trim((string) ($summaryLockForItad['locked_at'] ?? '')) !== '';
                if (! $summaryLockedForItad) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Lock the summary table before marking ITAD Serialization completed.',
                    ], 422);
                }
            }
        }
        $summaryRowMergePreserved = [];
        $notifySortingComplete = false;
        DB::transaction(function () use ($request, $order, $data, $incomingInventoryDetail, $shouldSyncAccountManager, $recordServicesSelectionUpdate, $lockServicesSelection, $existingServicesSelectionLocked, $completeSerialization, $roughCompleteSerialization, $lockRoughSummary, $lockSummaryTable, $unlockRoughSummary, $unlockSummaryTable, $actingUser, $pickupBySync, $isSuperAdmin, &$summaryRowMergePreserved, &$notifySortingComplete) {
            if ($completeSerialization) {
                $data['current_statuses'] = array_merge(
                    is_array($data['current_statuses'] ?? null) ? (array) $data['current_statuses'] : [],
                    [ErpOrderStatusService::TRACK_SERIALIZATION => ErpOrderStatus::SerializationCompleted->value],
                );
            }
            $services = collect((array) ($data['services'] ?? []))
                ->map(fn ($s) => trim((string) $s))
                ->filter()
                ->values()
                ->all();

            $serializationServices = collect((array) ($data['serialization_services'] ?? []))
                ->map(fn ($s) => trim((string) $s))
                ->filter()
                ->values()
                ->all();

            if (in_array('Summary Only', $serializationServices, true)) {
                $serializationServices = ['Summary Only'];
            }

            $summary = (string) ($data['summary'] ?? '');
            $notes = (string) ($data['notes'] ?? '');
            $combinedMessage = trim($summary.($summary !== '' && $notes !== '' ? "\n\n" : '').$notes);
            $nextMessage = array_key_exists('message', $data)
                ? (string) ($data['message'] ?? '')
                : ($combinedMessage !== '' ? $combinedMessage : (string) ($order->message ?? ''));
            $currentPayload = (array) ($order->crm_payload_json ?? []);
            $existingManual = (array) ($currentPayload['manual'] ?? []);
            $existingInventoryDetail = (array) ($currentPayload['inventory_detail'] ?? []);
            $existingSummary = (array) ($existingInventoryDetail['summary'] ?? []);
            $incomingSummary = (array) ($incomingInventoryDetail['summary'] ?? []);
            $summaryFields = [
                'order_id',
                'location',
                'part_number',
                'device_type',
                'serial_number',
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
                'notes',
                'hdd_model',
                'hdd_serial_number',
                'secondary_hdd_model',
                'secondary_hdd_serial_number',
                'erasure_method_1',
                'erasure_result_1',
                ...SummaryTestResultFields::KEYS,
                'next_step',
                'pk_status',
                'pk_date',
                'asin',
                'pk_team_notes',
                'marketplace_shipment_date',
            ];
            $existingSummaryLock = $this->summaryTableLockFromOrder($order, $existingInventoryDetail);
            $existingSummaryLocked = trim((string) ($existingSummaryLock['locked_at'] ?? '')) !== '';

            if (($existingSummaryLocked && ! $isSuperAdmin) || $unlockSummaryTable) {
                $normalizedSummary = (array) ($existingInventoryDetail['summary'] ?? []);
                $normalizedDevices = (array) ($existingInventoryDetail['devices'] ?? []);
                $normalizedSimpleSummary = (array) ($existingInventoryDetail['simple_summary'] ?? []);
                $summaryLayout = trim((string) ($existingInventoryDetail['summary_layout'] ?? ''));
            } else {
                $normalizedSummary = $this->normalizeInventorySummary($existingSummary, $incomingSummary, $summaryFields);

                $existingDevices = (array) ($existingInventoryDetail['devices'] ?? []);
                $incomingDevices = (array) ($incomingInventoryDetail['devices'] ?? []);
                $normalizedDevices = [];
                if (array_key_exists('devices', $incomingInventoryDetail)) {
                    $incomingNormalizedDevices = [];
                    foreach ($incomingDevices as $index => $device) {
                        $normalizedDevice = $this->normalizeSummaryDeviceRow($device, $index, $summaryFields);
                        if ($normalizedDevice !== null) {
                            $incomingNormalizedDevices[] = $normalizedDevice;
                        }
                    }
                    $summaryRowBaselines = is_array($data['summary_row_baselines'] ?? null)
                        ? (array) $data['summary_row_baselines']
                        : [];
                    $summaryRowDeletedKeys = is_array($data['summary_row_deleted_keys'] ?? null)
                        ? array_values(array_filter(array_map(
                            static fn ($key) => trim((string) $key),
                            (array) $data['summary_row_deleted_keys'],
                        )))
                        : [];
                    $deviceMerge = $this->mergeSummaryTableDevices(
                        $existingDevices,
                        $incomingNormalizedDevices,
                        $summaryRowBaselines,
                        $summaryFields,
                        $summaryRowDeletedKeys,
                    );
                    $normalizedDevices = $deviceMerge['devices'];
                    $summaryRowMergePreserved = array_merge(
                        $summaryRowMergePreserved,
                        $deviceMerge['preserved_keys'],
                    );
                } else {
                    foreach ($existingDevices as $index => $device) {
                        if (! is_array($device)) {
                            continue;
                        }
                        $existingDeviceSummary = (array) ($device['summary'] ?? []);
                        $normalizedDeviceSummary = $this->normalizeInventorySummary($existingDeviceSummary, [], $summaryFields);
                        $inventoryType = trim((string) ($device['inventory_type'] ?? $normalizedDeviceSummary['device_type'] ?? ''));
                        $inventoryNumber = trim((string) ($device['inventory_number'] ?? ''));
                        if ($inventoryType === '' && $inventoryNumber === '' && $normalizedDeviceSummary['order_id'] === '' && $normalizedDeviceSummary['serial_number'] === '') {
                            continue;
                        }
                        $normalizedDeviceSummary['device_type'] = $normalizedDeviceSummary['device_type'] !== ''
                            ? $normalizedDeviceSummary['device_type']
                            : $inventoryType;
                        $normalizedDevices[] = [
                            'inventory_type' => $inventoryType,
                            'inventory_number' => $inventoryNumber !== '' ? $inventoryNumber : (string) ($index + 1),
                            'summary' => $normalizedDeviceSummary,
                        ];
                    }
                }
                if ($normalizedDevices === [] && array_key_exists('devices', $incomingInventoryDetail)) {
                    $normalizedSummary = $this->normalizeInventorySummary(
                        [],
                        (array) ($incomingInventoryDetail['summary'] ?? []),
                        $summaryFields,
                    );
                }
                $legacySummaryHasInventorySignal = $normalizedSummary['device_type'] !== ''
                    || $normalizedSummary['serial_number'] !== '';
                if ($normalizedDevices === [] && ! array_key_exists('devices', $incomingInventoryDetail) && $legacySummaryHasInventorySignal) {
                    $normalizedDevices[] = [
                        'inventory_type' => $normalizedSummary['device_type'],
                        'inventory_number' => '1',
                        'summary' => $normalizedSummary,
                    ];
                }

                $normalizedSimpleSummary = array_key_exists('simple_summary', $incomingInventoryDetail)
                    ? (function () use ($existingInventoryDetail, $incomingInventoryDetail, $data, &$summaryRowMergePreserved) {
                        $simpleMerge = $this->mergeSimpleSummaryRows(
                            (array) ($existingInventoryDetail['simple_summary'] ?? []),
                            $this->normalizeSimpleSummaryRows((array) ($incomingInventoryDetail['simple_summary'] ?? [])),
                            is_array($data['summary_row_baselines'] ?? null) ? (array) $data['summary_row_baselines'] : [],
                            is_array($data['summary_row_deleted_keys'] ?? null)
                                ? array_values(array_filter(array_map(
                                    static fn ($key) => trim((string) $key),
                                    (array) $data['summary_row_deleted_keys'],
                                )))
                                : [],
                        );

                        $summaryRowMergePreserved = array_merge(
                            $summaryRowMergePreserved,
                            $simpleMerge['preserved_keys'],
                        );

                        return $simpleMerge['rows'];
                    })()
                    : (array) ($existingInventoryDetail['simple_summary'] ?? []);
                $summaryLayout = array_key_exists('summary_layout', $incomingInventoryDetail)
                    ? trim((string) ($incomingInventoryDetail['summary_layout'] ?? ''))
                    : trim((string) ($existingInventoryDetail['summary_layout'] ?? ''));
                if (
                    $order->marketplace_pushed_at !== null
                    || $this->devicesHaveRowLevelMarketplacePushStamps($existingDevices)
                ) {
                    $normalizedSummary = $this->preserveMarketplacePkFieldsOnSummary($existingSummary, $normalizedSummary);
                    $normalizedDevices = $this->preserveMarketplacePkFieldsOnDeviceSummaries($existingDevices, $normalizedDevices);
                }

                if ($normalizedDevices !== []) {
                    $serialError = SummarySerialNumberValidator::validateDevicesForOrder(
                        $normalizedDevices,
                        (int) $order->id,
                    );
                    if ($serialError !== null) {
                        throw new HttpResponseException(response()->json([
                            'status' => 'error',
                            'message' => $serialError,
                        ], 422));
                    }
                }
            }

            $summaryTableLock = $existingSummaryLock;
            if ($unlockSummaryTable) {
                $summaryTableLock = [];
            } elseif ($lockSummaryTable && ! $existingSummaryLocked) {
                $summaryTableLock = $this->lockSummaryTableRecord($existingSummaryLock, $actingUser);
            }
            $existingRoughNormalized = $this->roughSummaryWithLockFallback($order, $existingInventoryDetail);
            $existingRoughLocked = trim((string) ($existingRoughNormalized['locked_at'] ?? '')) !== '';
            if ($unlockRoughSummary) {
                $normalizedRoughSummary = $this->unlockRoughSummary($existingRoughNormalized);
            } elseif ($existingRoughLocked && ! $isSuperAdmin) {
                $normalizedRoughSummary = $existingRoughNormalized;
            } elseif (array_key_exists('rough_summary', $incomingInventoryDetail)) {
                $incomingRoughNormalized = $this->normalizeRoughSummary((array) ($incomingInventoryDetail['rough_summary'] ?? []));
                $normalizedRoughSummary = ($roughCompleteSerialization || $lockRoughSummary)
                    ? $this->lockRoughSummary($incomingRoughNormalized, $actingUser)
                    : $incomingRoughNormalized;
            } else {
                $normalizedRoughSummary = $existingRoughNormalized;
            }

            $optionNames = $pickupBySync->optionNames();
            $mergedPickupBy = array_key_exists('pickup_by', $incomingInventoryDetail)
                ? trim((string) ($incomingInventoryDetail['pickup_by'] ?? ''))
                : trim((string) ($existingInventoryDetail['pickup_by'] ?? ''));
            $mergedTracking = array_key_exists('tracking_number', $incomingInventoryDetail)
                ? trim((string) ($incomingInventoryDetail['tracking_number'] ?? ''))
                : trim((string) ($existingInventoryDetail['tracking_number'] ?? ''));
            $normalizedPickupBy = $pickupBySync->normalizePickupBy($mergedPickupBy, $optionNames);
            if (! $pickupBySync->isCarrierPickupBy($normalizedPickupBy, $optionNames)) {
                $mergedTracking = $mergedTracking !== '' ? $mergedTracking : '';
            }

            $normalizedInventoryDetail = array_merge($existingInventoryDetail, [
                'pickup_by' => $normalizedPickupBy,
                'tracking_number' => $mergedTracking !== '' ? $mergedTracking : null,
                'account_manager' => array_key_exists('account_manager', $incomingInventoryDetail)
                    ? trim((string) ($incomingInventoryDetail['account_manager'] ?? ''))
                    : ($existingInventoryDetail['account_manager'] ?? ''),
                'delivered_date' => array_key_exists('delivered_date', $incomingInventoryDetail)
                    ? ($incomingInventoryDetail['delivered_date'] ?: null)
                    : ($existingInventoryDetail['delivered_date'] ?? null),
                'delivery_date' => $pickupBySync->isHbTeamPickupBy($normalizedPickupBy)
                    ? null
                    : (array_key_exists('delivery_date', $incomingInventoryDetail)
                        ? ($incomingInventoryDetail['delivery_date'] ?: null)
                        : ($existingInventoryDetail['delivery_date'] ?? null)),
                'bol' => array_key_exists('bol', $incomingInventoryDetail)
                    ? trim((string) ($incomingInventoryDetail['bol'] ?? ''))
                    : ($existingInventoryDetail['bol'] ?? ''),
                'certificates' => $this->certificateService->normalizeCertificates(
                    (array) ($incomingInventoryDetail['certificates'] ?? ($existingInventoryDetail['certificates'] ?? []))
                ),
                'devices' => $normalizedDevices,
                'summary' => $normalizedSummary,
                'simple_summary' => $normalizedSimpleSummary,
                'summary_layout' => $summaryLayout,
                'rough_summary' => $normalizedRoughSummary,
                'summary_table_lock' => $summaryTableLock,
                'summary_table_updated_at' => (
                    array_key_exists('devices', $incomingInventoryDetail)
                    || array_key_exists('simple_summary', $incomingInventoryDetail)
                    || array_key_exists('summary_layout', $incomingInventoryDetail)
                    || array_key_exists('summary', $incomingInventoryDetail)
                ) ? now()->toIso8601String() : ($existingInventoryDetail['summary_table_updated_at'] ?? null),
            ]);
            if (($normalizedInventoryDetail['simple_summary'] ?? []) !== []) {
                $normalizedInventoryDetail['devices'] = [];
            }
            $devicesAfter = (array) ($normalizedInventoryDetail['devices'] ?? []);
            if ($devicesAfter !== []) {
                $normalizedInventoryDetail['summary'] = (array) ($devicesAfter[0]['summary'] ?? $normalizedSummary);
            }
            unset($normalizedInventoryDetail['pickup_photos']);

            $manualPayload = $this->buildManualPayload(
                $existingManual,
                $data,
                $summary,
                $notes,
                $services,
                $serializationServices,
                $recordServicesSelectionUpdate || $lockServicesSelection,
                $lockServicesSelection,
                $existingServicesSelectionLocked,
                $actingUser,
            );
            $manualServices = (array) ($manualPayload['services'] ?? []);
            $manualSerializationServices = (array) ($manualPayload['serialization_services'] ?? []);
            $shouldSyncStatuses = array_key_exists('current_statuses', $data)
                || array_key_exists('statuses', $data);
            $existingCurrentStatuses = $this->orderStatusService->normalizeCurrentStatuses(
                is_array($order->current_statuses) && $order->current_statuses !== []
                    ? (array) $order->current_statuses
                    : $this->orderStatusService->currentStatusesFromFlat(
                        is_array($order->statuses) && $order->statuses !== []
                            ? $order->statuses
                            : [
                                $order->status instanceof ErpOrderStatus
                                    ? $order->status->value
                                    : (string) ($order->status ?? ErpOrderStatus::Scheduled->value),
                            ]
                    )
            );
            $nextCurrentStatuses = $shouldSyncStatuses
                ? (array_key_exists('current_statuses', $data)
                    ? $this->orderStatusService->mergeCurrentStatuses(
                        $existingCurrentStatuses,
                        (array) ($data['current_statuses'] ?? []),
                    )
                    : (array_key_exists('statuses', $data)
                        ? $this->orderStatusService->currentStatusesFromFlat(
                            $this->orderStatusService->normalize((array) ($data['statuses'] ?? [])),
                        )
                        : $this->orderStatusService->syncCurrentStatusesFromSelections(
                            $existingCurrentStatuses,
                            $manualServices,
                            $manualSerializationServices,
                        )))
                : $existingCurrentStatuses;
            if ($shouldSyncStatuses) {
                $nextCurrentStatuses = $this->orderStatusService->reconcileCurrentStatuses(
                    $nextCurrentStatuses,
                    $manualServices,
                    $manualSerializationServices,
                );
            }

            $nextStatuses = $this->orderStatusService->flattenCurrentStatuses($nextCurrentStatuses);
            $nextStatus = array_key_exists('status', $data)
                ? (string) $data['status']
                : ($shouldSyncStatuses
                    ? $this->orderStatusService->displayStatus($nextCurrentStatuses)
                    : ($order->status instanceof ErpOrderStatus ? $order->status->value : (string) $order->status));

            $encodeCurrent = static function (array $a): string {
                ksort($a);

                return json_encode($a);
            };
            $oldFlatNormalized = $this->orderStatusService->normalize(
                is_array($order->statuses) ? $order->statuses : [
                    $order->status instanceof ErpOrderStatus
                        ? $order->status->value
                        : (string) ($order->status ?? ErpOrderStatus::Scheduled->value),
                ],
            );
            $statusPayloadChanged = $shouldSyncStatuses && (
                $encodeCurrent($existingCurrentStatuses) !== $encodeCurrent($nextCurrentStatuses)
                || json_encode($oldFlatNormalized) !== json_encode($nextStatuses)
            );

            $prevSerialization = $existingCurrentStatuses[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null;
            $nextSerialization = $nextCurrentStatuses[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null;

            if (
                $statusPayloadChanged
                && $nextSerialization === ErpOrderStatus::SerializationCompleted->value
                && $prevSerialization !== ErpOrderStatus::SerializationCompleted->value
                && $this->orderStatusService->requiresItadSerializationWorkflow($serializationServices)
            ) {
                $notifySortingComplete = true;
            }

            $serializationPendingAt = $order->serialization_pending_at;
            $pickedUpAt = $order->picked_up_at;
            $resolvedPickupDate = array_key_exists('pickup_date', $data)
                ? $data['pickup_date']
                : $order->pickup_date;
            $serializationWorkflowStatuses = [
                ErpOrderStatus::SerializationPending->value,
                ErpOrderStatus::SerializationInProgress->value,
                ErpOrderStatus::SerializationCompleted->value,
            ];
            if ($shouldSyncStatuses && in_array($nextSerialization, $serializationWorkflowStatuses, true)) {
                $enteringSerializationWorkflow = ! in_array((string) $prevSerialization, $serializationWorkflowStatuses, true);
                if ($nextSerialization === ErpOrderStatus::SerializationPending->value) {
                    if ($prevSerialization !== ErpOrderStatus::SerializationPending->value) {
                        $serializationPendingAt = now();
                        $pickedUpAt = now();
                        if (! array_key_exists('pickup_date', $data) && blank($order->pickup_date)) {
                            $resolvedPickupDate = now()->toDateString();
                        }
                    } elseif ($serializationPendingAt === null) {
                        $serializationPendingAt = now();
                        if ($pickedUpAt === null) {
                            $pickedUpAt = now();
                        }
                    }
                } elseif ($serializationPendingAt === null) {
                    // Skipped pending in UI but still record when inbound sorting workflow started.
                    $serializationPendingAt = now();
                    if ($pickedUpAt === null) {
                        $pickedUpAt = now();
                    }
                    if ($enteringSerializationWorkflow && ! array_key_exists('pickup_date', $data) && blank($order->pickup_date)) {
                        $resolvedPickupDate = now()->toDateString();
                    }
                }
            }

            $statusActivity = (array) ($currentPayload['current_status_activity'] ?? []);
            if ($statusPayloadChanged) {
                $statusActivity = $this->mergeCurrentStatusActivity(
                    $statusActivity,
                    $existingCurrentStatuses,
                    $nextCurrentStatuses,
                    $actingUser,
                );
            }

            $nextPayload = array_merge($currentPayload, [
                'manual' => $manualPayload,
                'inventory_detail' => $normalizedInventoryDetail,
            ]);
            if ($statusActivity !== []) {
                $nextPayload['current_status_activity'] = $statusActivity;
            }

            $orderPickupBefore = OrderSectionActivityLogger::pickupDetailsSnapshot($order, $existingInventoryDetail);

            $order->update([
                'title' => $data['title'] ?? $order->title,
                'type_of_equipment' => $data['type_of_equipment'] ?? $order->type_of_equipment,
                'quantity' => $data['quantity'] ?? $order->quantity,
                'estimate_value' => $data['estimate_value'] ?? $order->estimate_value,
                'pickup_cost' => $data['pickup_cost'] ?? $order->pickup_cost,
                'pickup_cost_status' => $data['pickup_cost_status'] ?? $order->pickup_cost_status,
                'status' => $nextStatus,
                'statuses' => $shouldSyncStatuses ? $nextStatuses : $order->statuses,
                'current_statuses' => $shouldSyncStatuses ? $nextCurrentStatuses : $order->current_statuses,
                'qualify_status' => $data['qualify_status'] ?? $order->qualify_status,
                'pickup_date' => array_key_exists('pickup_date', $data) ? $data['pickup_date'] : $resolvedPickupDate,
                'start_date' => $data['start_date'] ?? $order->start_date,
                'serialization_pending_at' => $serializationPendingAt,
                'picked_up_at' => $pickedUpAt,
                'pickup_address_id' => array_key_exists('pickup_address_id', $data)
                    ? ((int) ($data['pickup_address_id'] ?? 0) ?: null)
                    : $order->pickup_address_id,
                'pickup_inbound_source' => array_key_exists('pickup_inbound_source', $data)
                    ? ($data['pickup_inbound_source'] !== null && $data['pickup_inbound_source'] !== ''
                        ? (string) $data['pickup_inbound_source']
                        : null)
                    : $order->pickup_inbound_source,
                'pickup_inbound_count' => array_key_exists('pickup_inbound_count', $data)
                    ? ($data['pickup_inbound_count'] !== null && $data['pickup_inbound_count'] !== ''
                        ? (int) $data['pickup_inbound_count']
                        : null)
                    : $order->pickup_inbound_count,
                'pickup_total_weight_lbs' => array_key_exists('pickup_total_weight_lbs', $data)
                    ? ($data['pickup_total_weight_lbs'] !== null && $data['pickup_total_weight_lbs'] !== ''
                        ? (float) $data['pickup_total_weight_lbs']
                        : null)
                    : $order->pickup_total_weight_lbs,
                'message' => $nextMessage,
                'crm_payload_json' => $nextPayload,
            ]);

            if ($statusPayloadChanged) {
                ActivityLogger::record(
                    'erp_order.status_updated',
                    'erp_order',
                    (int) $order->id,
                    [
                        'source_order_id' => (string) $order->source_order_id,
                        'erp_order_id' => (int) $order->id,
                        'from_current_statuses' => $existingCurrentStatuses,
                        'to_current_statuses' => $nextCurrentStatuses,
                        'from_statuses' => $oldFlatNormalized,
                        'to_statuses' => $nextStatuses,
                        'changed_tracks' => $this->changedStatusTracks($existingCurrentStatuses, $nextCurrentStatuses),
                    ],
                    $request,
                    $actingUser?->id,
                );
            }

            if ($lockSummaryTable && ! $existingSummaryLocked) {
                ActivityLogger::record(
                    'erp_order.summary_table_locked',
                    'erp_order',
                    (int) $order->id,
                    [
                        'source_order_id' => (string) $order->source_order_id,
                        'erp_order_id' => (int) $order->id,
                        'summary_layout' => $summaryLayout,
                        'serialization_status' => ErpOrderStatus::SerializationCompleted->value,
                    ],
                    $request,
                    $actingUser?->id,
                );
            }

            if ($unlockSummaryTable) {
                ActivityLogger::record(
                    'erp_order.summary_table_unlocked',
                    'erp_order',
                    (int) $order->id,
                    [
                        'source_order_id' => (string) $order->source_order_id,
                        'erp_order_id' => (int) $order->id,
                        'before' => $existingSummaryLock,
                        'after' => $summaryTableLock,
                        'was_locked' => $existingSummaryLocked,
                        'unlocked_by' => $this->actingUserAuditRecord($actingUser),
                        'scope' => 'summary_table',
                    ],
                    $request,
                    $actingUser?->id,
                );
            }

            if ($roughCompleteSerialization && ! $existingRoughLocked) {
                ActivityLogger::record(
                    'erp_order.rough_summary_completed',
                    'erp_order',
                    (int) $order->id,
                    [
                        'source_order_id' => (string) $order->source_order_id,
                        'erp_order_id' => (int) $order->id,
                        'rough_summary' => $normalizedRoughSummary,
                        'serialization_status' => ErpOrderStatus::SerializationCompleted->value,
                    ],
                    $request,
                    $actingUser?->id,
                );
            }

            if ($unlockRoughSummary) {
                ActivityLogger::record(
                    'erp_order.rough_summary_unlocked',
                    'erp_order',
                    (int) $order->id,
                    [
                        'source_order_id' => (string) $order->source_order_id,
                        'erp_order_id' => (int) $order->id,
                        'before' => [
                            'locked_at' => $existingRoughNormalized['locked_at'] ?? null,
                            'locked_by' => $existingRoughNormalized['locked_by'] ?? null,
                        ],
                        'after' => [
                            'locked_at' => null,
                            'locked_by' => null,
                        ],
                        'was_locked' => $existingRoughLocked,
                        'unlocked_by' => $this->actingUserAuditRecord($actingUser),
                        'scope' => 'rough_weight',
                    ],
                    $request,
                    $actingUser?->id,
                );
            }

            OrderSectionActivityLogger::recordInventoryPatchSections(
                $order,
                $existingInventoryDetail,
                $normalizedInventoryDetail,
                $incomingInventoryDetail,
                $data,
                $orderPickupBefore,
                OrderSectionActivityLogger::pickupDetailsSnapshot($order, $normalizedInventoryDetail),
                $request,
                $actingUser?->id,
            );

            if ($shouldSyncAccountManager) {
                $this->accountManagerSync->propagateFromOrder(
                    $order->fresh(),
                    (string) ($normalizedInventoryDetail['account_manager'] ?? ''),
                );
            }

            if (array_key_exists('devices', $data)) {
                ErpOrderDetail::query()->where('erp_order_id', $order->id)->delete();
                foreach ((array) $data['devices'] as $idx => $device) {
                    $name = trim((string) ($device['device_name'] ?? ''));
                    $category = trim((string) ($device['category'] ?? ''));
                    $serial = trim((string) ($device['serial_number'] ?? ''));
                    $count = (int) ($device['count'] ?? 1);
                    if ($name === '' && $category === '' && $serial === '') {
                        continue;
                    }
                    ErpOrderDetail::query()->create([
                        'erp_order_id' => $order->id,
                        'order_seq' => (string) (($device['order_seq'] ?? '') ?: ('ITEM-'.($idx + 1))),
                        'pk_status' => $order->status,
                        'make_model' => $name,
                        'model_type' => $category,
                        'serial_number' => $serial,
                        'condition' => $count > 1 ? "x{$count}" : '1',
                        'next_steps' => '',
                        'market' => '',
                        'notes' => $device['notes'] ?? null,
                    ]);
                }
            }
        });

        if ($notifySortingComplete) {
            $freshOrder = $order->fresh();
            if ($freshOrder) {
                $this->notificationScanner->notifySortingComplete($freshOrder);
            }
        }

        return response()->json([
            'status' => 'ok',
            'data' => $this->orderForResponse($order->fresh() ?? $order),
            'summary_row_merge_preserved' => array_values(array_unique($summaryRowMergePreserved)),
        ]);
    }

    public function destroy(ErpOrder $order)
    {
        $order->delete();

        return response()->json(['status' => 'ok']);
    }

    private function orderForResponse(ErpOrder $order, array $relations = ['company', 'detailRows']): ErpOrder
    {
        if ($relations !== []) {
            $order->loadMissing($relations);
        }

        $hydrated = OrderRelationalPayloadService::hydrateOrder($order);
        $user = request()->user();
        if ($hydrated->relationLoaded('company') && $hydrated->company && ! ErpOrderViewPermissions::userCanViewContact($user)) {
            ErpOrderViewPermissions::redactCompanyContactFields($hydrated->company);
        }

        return $hydrated;
    }

    public function uploadCertificates(Request $request, ErpOrder $order)
    {
        $files = $this->certificateService->collectUploadedFiles($request);

        $validator = Validator::make(
            ['certificates' => $files],
            [
                'certificates' => ['required', 'array', 'min:1'],
                'certificates.*' => ['required', 'file', 'mimes:pdf', 'max:10240'],
            ],
            [
                'certificates.required' => 'No PDF files were received. Use PDF format under 10 MB.',
                'certificates.min' => 'Upload at least one PDF.',
                'certificates.*.mimes' => 'Certificates must be PDF files (.pdf).',
                'certificates.*.max' => 'Each PDF must be 10 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $validatedFiles = $validator->validated()['certificates'];

        $certificatesBefore = OrderSectionActivityLogger::certificatesSnapshot(
            (array) data_get($order->crm_payload_json, 'inventory_detail', []),
        );

        $newRows = $this->certificateService->storeUploadedFiles($order, $validatedFiles);

        $result = $this->certificateService->persistNewCertificateRows($order, $newRows);
        $freshOrder = $result['order']->fresh() ?? $result['order'];
        $certificatesAfter = OrderSectionActivityLogger::certificatesSnapshot(
            (array) data_get($freshOrder->crm_payload_json, 'inventory_detail', []),
        );
        OrderSectionActivityLogger::logCertificatesUpload(
            $freshOrder,
            $certificatesBefore,
            $certificatesAfter,
            array_values(array_filter(array_map(
                fn (array $row): string => trim((string) ($row['name'] ?? '')),
                $newRows,
            ))),
            $request,
            $request->user()?->id,
        );

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function presignCertificateUploads(Request $request, ErpOrder $order)
    {
        if (! $this->certificateService->supportsDirectUpload()) {
            return response()->json([
                'status' => 'error',
                'code' => 'direct_upload_unavailable',
                'message' => 'Certificate storage is not configured for direct S3 upload.',
            ], 409);
        }

        $validator = Validator::make(
            $request->all(),
            [
                'files' => ['required', 'array', 'min:1', 'max:25'],
                'files.*.name' => ['required', 'string', 'max:255'],
                'files.*.size' => ['required', 'integer', 'min:1', 'max:10485760'],
            ],
            [
                'files.max' => 'Upload at most 25 PDFs per request.',
                'files.*.size.max' => 'Each PDF must be 10 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $filesMeta = $validator->validated()['files'];
        foreach ($filesMeta as $row) {
            $name = (string) ($row['name'] ?? '');
            if ($name === '' || ! preg_match('/\.pdf$/i', $name)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Certificate filenames must end with .pdf.',
                ], 422);
            }
        }

        try {
            $uploads = $this->certificateService->presignCertificateUploads($order, $filesMeta);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to create upload URLs.',
            ], 500);
        }

        if ($uploads === []) {
            return response()->json([
                'status' => 'error',
                'message' => 'No upload URLs were generated.',
            ], 422);
        }

        return response()->json([
            'status' => 'ok',
            'data' => ['uploads' => $uploads],
        ]);
    }

    public function registerCertificates(Request $request, ErpOrder $order)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'rows' => ['required', 'array', 'min:1', 'max:25'],
                'rows.*.path' => ['required', 'string', 'max:512'],
                'rows.*.name' => ['required', 'string', 'max:255'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $rowsIn = $validator->validated()['rows'];
        $prefix = 'orders/'.$order->id.'/';

        $newRows = [];
        foreach ($rowsIn as $row) {
            $path = $this->certificateService->normalizeCertificateObjectPath((string) $row['path']);
            if ($path === '' || ! str_starts_with($path, $prefix)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid certificate path for this order.',
                ], 422);
            }

            if (! $this->certificateService->certificateExists($path)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Upload did not arrive in storage yet (check S3 CORS or retry).',
                ], 422);
            }

            $newRows[] = [
                'name' => (string) $row['name'],
                'path' => $path,
                'url' => null,
            ];
        }

        $certificatesBefore = OrderSectionActivityLogger::certificatesSnapshot(
            (array) data_get($order->crm_payload_json, 'inventory_detail', []),
        );

        $result = $this->certificateService->persistNewCertificateRows($order, $newRows);
        $freshOrder = $result['order']->fresh() ?? $result['order'];
        $certificatesAfter = OrderSectionActivityLogger::certificatesSnapshot(
            (array) data_get($freshOrder->crm_payload_json, 'inventory_detail', []),
        );
        OrderSectionActivityLogger::logCertificatesUpload(
            $freshOrder,
            $certificatesBefore,
            $certificatesAfter,
            array_values(array_filter(array_map(
                fn (array $row): string => trim((string) ($row['name'] ?? '')),
                $newRows,
            ))),
            $request,
            $request->user()?->id,
        );

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function certificateLink(Request $request, ErpOrder $order, int $certificateIndex)
    {
        $resolved = $this->resolveCertificateRow($order, $certificateIndex);
        if ($resolved === null) {
            return response()->json([
                'status' => 'error',
                'message' => $this->certificateMissingMessage($order, $certificateIndex),
            ], 404);
        }

        ['certificate' => $certificate, 'path' => $path] = $resolved;
        $displayName = trim((string) ($certificate['name'] ?? 'certificate.pdf'));
        $download = (string) $request->query('download', '') === '1';

        try {
            $url = $this->certificateService->accessibleUrl($path, $displayName, $download);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to generate file link.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => [
                'url' => $url,
            ],
        ]);
    }

    /**
     * Redirect to a presigned S3 URL (auth required on this endpoint to obtain the link).
     */
    public function certificate(Request $request, ErpOrder $order, int $certificateIndex)
    {
        $resolved = $this->resolveCertificateRow($order, $certificateIndex);
        if ($resolved === null) {
            return response()->json([
                'status' => 'error',
                'message' => $this->certificateMissingMessage($order, $certificateIndex),
            ], 404);
        }

        ['certificate' => $certificate, 'path' => $path] = $resolved;
        $displayName = trim((string) ($certificate['name'] ?? 'certificate.pdf'));
        $download = (string) $request->query('download', '') === '1';

        try {
            $url = $this->certificateService->accessibleUrl($path, $displayName, $download);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to generate file link.',
            ], 500);
        }

        return redirect()->away($url);
    }

    public function uploadPickupPhotos(Request $request, ErpOrder $order)
    {
        $files = $this->pickupPhotoService->collectUploadedFiles($request);

        $validator = Validator::make(
            ['pickup_photos' => $files],
            [
                'pickup_photos' => ['required', 'array', 'min:1'],
                'pickup_photos.*' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif,heic,heif', 'max:20480'],
            ],
            [
                'pickup_photos.required' => 'No image files were received.',
                'pickup_photos.min' => 'Upload at least one image.',
                'pickup_photos.*.mimes' => 'Pickup photos must be images (JPEG, PNG, WebP, GIF, HEIC).',
                'pickup_photos.*.max' => 'Each image must be 20 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $validatedFiles = $validator->validated()['pickup_photos'];

        $photosBefore = OrderSectionActivityLogger::pickupPhotosSnapshot($order);

        $newRows = $this->pickupPhotoService->storeUploadedFiles($order, $validatedFiles);

        $result = $this->pickupPhotoService->persistNewPhotoRows($order, $newRows);
        $freshOrder = $result['order']->fresh() ?? $result['order'];
        OrderSectionActivityLogger::logPickupPhotosChange(
            $freshOrder,
            $photosBefore,
            OrderSectionActivityLogger::pickupPhotosSnapshot($freshOrder),
            'upload',
            $request,
            $request->user()?->id,
            [
                'added_file_names' => array_values(array_filter(array_map(
                    fn (array $row): string => trim((string) ($row['name'] ?? '')),
                    $newRows,
                ))),
            ],
        );

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function presignPickupPhotoUploads(Request $request, ErpOrder $order)
    {
        if (! $this->pickupPhotoService->supportsDirectUpload()) {
            return response()->json([
                'status' => 'error',
                'code' => 'direct_upload_unavailable',
                'message' => 'Pickup photo storage is not configured for direct S3 upload.',
            ], 409);
        }

        $validator = Validator::make(
            $request->all(),
            [
                'files' => ['required', 'array', 'min:1', 'max:25'],
                'files.*.name' => ['required', 'string', 'max:255'],
                'files.*.size' => ['required', 'integer', 'min:1', 'max:20971520'],
            ],
            [
                'files.max' => 'Upload at most 25 images per request.',
                'files.*.size.max' => 'Each image must be 20 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $filesMeta = $validator->validated()['files'];
        $allowed = '/\.(jpe?g|png|webp|gif|heic|heif)$/i';
        foreach ($filesMeta as $row) {
            $name = (string) ($row['name'] ?? '');
            if ($name === '' || ! preg_match($allowed, $name)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Pickup photo filenames must end with .jpg, .jpeg, .png, .webp, .gif, .heic, or .heif.',
                ], 422);
            }
        }

        try {
            $uploads = $this->pickupPhotoService->presignPhotoUploads($order, $filesMeta);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to create upload URLs.',
            ], 500);
        }

        if ($uploads === []) {
            return response()->json([
                'status' => 'error',
                'message' => 'No upload URLs were generated.',
            ], 422);
        }

        return response()->json([
            'status' => 'ok',
            'data' => ['uploads' => $uploads],
        ]);
    }

    public function registerPickupPhotos(Request $request, ErpOrder $order)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'rows' => ['required', 'array', 'min:1', 'max:25'],
                'rows.*.path' => ['required', 'string', 'max:512'],
                'rows.*.name' => ['required', 'string', 'max:255'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $rowsIn = $validator->validated()['rows'];
        $prefix = 'orders/'.$order->id.'/';

        $newRows = [];
        foreach ($rowsIn as $row) {
            $path = $this->certificateService->normalizeCertificateObjectPath((string) $row['path']);
            if ($path === '' || ! str_starts_with($path, $prefix)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid pickup photo path for this order.',
                ], 422);
            }

            if (! str_contains($path, '-pickup-')) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid pickup photo object key.',
                ], 422);
            }

            if (! $this->pickupPhotoService->photoExists($path)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Upload did not arrive in storage yet (check S3 CORS or retry).',
                ], 422);
            }

            $newRows[] = [
                'name' => (string) $row['name'],
                'path' => $path,
                'url' => null,
            ];
        }

        $photosBefore = OrderSectionActivityLogger::pickupPhotosSnapshot($order);

        $result = $this->pickupPhotoService->persistNewPhotoRows($order, $newRows);
        $freshOrder = $result['order']->fresh() ?? $result['order'];
        OrderSectionActivityLogger::logPickupPhotosChange(
            $freshOrder,
            $photosBefore,
            OrderSectionActivityLogger::pickupPhotosSnapshot($freshOrder),
            'upload',
            $request,
            $request->user()?->id,
            [
                'added_file_names' => array_values(array_filter(array_map(
                    fn (array $row): string => trim((string) ($row['name'] ?? '')),
                    $newRows,
                ))),
            ],
        );

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function deletePickupPhoto(Request $request, ErpOrder $order, int $photoIndex)
    {
        $photosBefore = OrderSectionActivityLogger::pickupPhotosSnapshot($order);
        $removedName = OrderSectionActivityLogger::fileNamesFromRows(
            (array) ($order->pickup_photos_json ?? []),
        )[$photoIndex] ?? '';

        try {
            $result = $this->pickupPhotoService->removePhotoAtIndex($order, $photoIndex);
        } catch (\RuntimeException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 404);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to remove pickup photo.',
            ], 500);
        }

        $freshOrder = $result['order']->fresh() ?? $result['order'];
        OrderSectionActivityLogger::logPickupPhotosChange(
            $freshOrder,
            $photosBefore,
            OrderSectionActivityLogger::pickupPhotosSnapshot($freshOrder),
            'remove',
            $request,
            $request->user()?->id,
            ['removed_file_name' => $removedName],
        );

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ]);
    }

    public function pickupPhotoLink(Request $request, ErpOrder $order, int $photoIndex)
    {
        $resolved = $this->resolvePickupPhotoRow($order, $photoIndex);
        if ($resolved === null) {
            return response()->json([
                'status' => 'error',
                'message' => $this->pickupPhotoMissingMessage($order, $photoIndex),
            ], 404);
        }

        ['photo' => $photo, 'path' => $path] = $resolved;
        $displayName = trim((string) ($photo['name'] ?? 'photo.jpg'));
        $download = (string) $request->query('download', '') === '1';

        try {
            $url = $this->pickupPhotoService->accessiblePhotoUrl($path, $displayName, $download);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to generate file link.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => [
                'url' => $url,
            ],
        ]);
    }

    /**
     * @return array{photo: array<string, mixed>, path: string}|null
     */
    private function resolvePickupPhotoRow(ErpOrder $order, int $photoIndex): ?array
    {
        $photos = $this->pickupPhotoService->normalizePhotos((array) ($order->pickup_photos_json ?? []));

        if (! array_key_exists($photoIndex, $photos)) {
            return null;
        }

        $photo = (array) $photos[$photoIndex];
        $path = trim((string) ($photo['path'] ?? ''));
        if ($path === '' || ! $this->pickupPhotoService->photoExists($path)) {
            return null;
        }

        return ['photo' => $photo, 'path' => $path];
    }

    private function pickupPhotoMissingMessage(ErpOrder $order, int $photoIndex): string
    {
        $photos = $this->pickupPhotoService->normalizePhotos((array) ($order->pickup_photos_json ?? []));

        if (! array_key_exists($photoIndex, $photos)) {
            return 'Pickup photo not found.';
        }

        return 'Pickup photo file is missing.';
    }

    public function uploadLeadImages(Request $request, ErpOrder $order)
    {
        $files = $this->leadImageService->collectUploadedFiles($request);

        $validator = Validator::make(
            ['lead_images' => $files],
            [
                'lead_images' => ['required', 'array', 'min:1'],
                'lead_images.*' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif,heic,heif', 'max:20480'],
            ],
            [
                'lead_images.required' => 'No image files were received.',
                'lead_images.min' => 'Upload at least one image.',
                'lead_images.*.mimes' => 'Lead images must be images (JPEG, PNG, WebP, GIF, HEIC).',
                'lead_images.*.max' => 'Each image must be 20 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $validatedFiles = $validator->validated()['lead_images'];
        $newRows = $this->leadImageService->storeUploadedFiles($order, $validatedFiles);
        $result = $this->leadImageService->persistNewImageRows($order, $newRows);

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function presignLeadImageUploads(Request $request, ErpOrder $order)
    {
        if (! $this->leadImageService->supportsDirectUpload()) {
            return response()->json([
                'status' => 'error',
                'code' => 'direct_upload_unavailable',
                'message' => 'Photo storage is not configured for direct S3 upload.',
            ], 409);
        }

        $validator = Validator::make(
            $request->all(),
            [
                'files' => ['required', 'array', 'min:1', 'max:25'],
                'files.*.name' => ['required', 'string', 'max:255'],
                'files.*.size' => ['required', 'integer', 'min:1', 'max:20971520'],
            ],
            [
                'files.max' => 'Upload at most 25 images per request.',
                'files.*.size.max' => 'Each image must be 20 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $filesMeta = $validator->validated()['files'];
        $allowed = '/\.(jpe?g|png|webp|gif|heic|heif)$/i';
        foreach ($filesMeta as $row) {
            $name = (string) ($row['name'] ?? '');
            if ($name === '' || ! preg_match($allowed, $name)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Lead image filenames must end with .jpg, .jpeg, .png, .webp, .gif, .heic, or .heif.',
                ], 422);
            }
        }

        try {
            $uploads = $this->leadImageService->presignImageUploads($order, $filesMeta);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to create upload URLs.',
            ], 500);
        }

        if ($uploads === []) {
            return response()->json([
                'status' => 'error',
                'message' => 'No upload URLs were generated.',
            ], 422);
        }

        return response()->json([
            'status' => 'ok',
            'data' => ['uploads' => $uploads],
        ]);
    }

    public function registerLeadImages(Request $request, ErpOrder $order)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'rows' => ['required', 'array', 'min:1', 'max:25'],
                'rows.*.path' => ['required', 'string', 'max:512'],
                'rows.*.name' => ['required', 'string', 'max:255'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $rowsIn = $validator->validated()['rows'];
        $prefix = 'orders/'.$order->id.'/';

        $newRows = [];
        foreach ($rowsIn as $row) {
            $path = $this->certificateService->normalizeCertificateObjectPath((string) $row['path']);
            if ($path === '' || ! str_starts_with($path, $prefix)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid lead image path for this order.',
                ], 422);
            }

            if (! str_contains($path, '-lead-')) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid lead image object key.',
                ], 422);
            }

            if (! $this->leadImageService->imageExists($path)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Upload did not arrive in storage yet (check S3 CORS or retry).',
                ], 422);
            }

            $newRows[] = [
                'name' => (string) $row['name'],
                'path' => $path,
                'url' => null,
            ];
        }

        $result = $this->leadImageService->persistNewImageRows($order, $newRows);

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function deleteLeadImage(Request $request, ErpOrder $order, int $imageIndex)
    {
        try {
            $result = $this->leadImageService->removeImageAtIndex($order, $imageIndex);
        } catch (\RuntimeException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 404);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to remove lead image.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ]);
    }

    public function leadImageLink(Request $request, ErpOrder $order, int $imageIndex)
    {
        $resolved = $this->resolveLeadImageRow($order, $imageIndex);
        if ($resolved === null) {
            return response()->json([
                'status' => 'error',
                'message' => $this->leadImageMissingMessage($order, $imageIndex),
            ], 404);
        }

        $download = (string) $request->query('download', '') === '1';

        if (($resolved['external_url'] ?? null) !== null) {
            return response()->json([
                'status' => 'ok',
                'data' => [
                    'url' => (string) $resolved['external_url'],
                ],
            ]);
        }

        ['image' => $image, 'path' => $path] = $resolved;
        $displayName = trim((string) ($image['name'] ?? 'photo.jpg'));

        try {
            $url = $this->leadImageService->accessibleImageUrl($path, $displayName, $download);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to generate file link.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => [
                'url' => $url,
            ],
        ]);
    }

    /**
     * @return array{image: array<string, mixed>, path: string, external_url?: string}|null
     */
    private function resolveLeadImageRow(ErpOrder $order, int $imageIndex): ?array
    {
        $images = $this->leadImageService->normalizeImages((array) ($order->lead_images_json ?? []));

        if (! array_key_exists($imageIndex, $images)) {
            return null;
        }

        $image = (array) $images[$imageIndex];
        $path = trim((string) ($image['path'] ?? ''));
        if ($path !== '' && $this->leadImageService->imageExists($path)) {
            return ['image' => $image, 'path' => $path];
        }

        $externalUrl = trim((string) ($image['url'] ?? ''));
        if ($externalUrl !== '') {
            return ['image' => $image, 'path' => '', 'external_url' => $externalUrl];
        }

        return null;
    }

    private function leadImageMissingMessage(ErpOrder $order, int $imageIndex): string
    {
        $images = $this->leadImageService->normalizeImages((array) ($order->lead_images_json ?? []));

        if (! array_key_exists($imageIndex, $images)) {
            return 'Lead image not found.';
        }

        return 'Lead image file is missing.';
    }

    public function uploadSummaryRowPhotos(Request $request, ErpOrder $order)
    {
        $files = $this->summaryPhotoService->collectUploadedFiles($request);

        $validator = Validator::make(
            [
                'serial_number' => $request->input('serial_number'),
                'order_id' => $request->input('order_id'),
                'summary_photos' => $files,
            ],
            [
                'serial_number' => ['nullable', 'string', 'max:150'],
                'order_id' => ['nullable', 'string', 'max:100'],
                'summary_photos' => ['required', 'array', 'min:1', 'max:25'],
                'summary_photos.*' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif,heic,heif', 'max:20480'],
            ],
            [
                'summary_photos.required' => 'No image files were received.',
                'summary_photos.min' => 'Upload at least one image.',
                'summary_photos.max' => 'Upload at most 25 images per request.',
                'summary_photos.*.mimes' => 'Photos must be images (JPEG, PNG, WebP, GIF, HEIC).',
                'summary_photos.*.max' => 'Each image must be 20 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();
        $rowError = $this->summaryRowIdentityError($data);
        if ($rowError !== null) {
            return response()->json(['status' => 'error', 'message' => $rowError], 422);
        }

        try {
            $this->summaryPhotoService->resolveSummaryRow(
                $order,
                (string) ($data['serial_number'] ?? ''),
                (string) ($data['order_id'] ?? ''),
            );
        } catch (\RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 404);
        }

        $newRows = $this->summaryPhotoService->storeUploadedFiles($order, $data['summary_photos']);

        try {
            $result = $this->summaryPhotoService->appendPhotosToRow(
                $order,
                (string) ($data['serial_number'] ?? ''),
                (string) ($data['order_id'] ?? ''),
                $newRows,
            );
        } catch (\RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 404);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to save summary photos.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function presignSummaryRowPhotoUploads(Request $request, ErpOrder $order)
    {
        if (! $this->summaryPhotoService->supportsDirectUpload()) {
            return response()->json([
                'status' => 'error',
                'code' => 'direct_upload_unavailable',
                'message' => 'Photo storage is not configured for direct S3 upload.',
            ], 409);
        }

        $validator = Validator::make(
            $request->all(),
            [
                'serial_number' => ['nullable', 'string', 'max:150'],
                'order_id' => ['nullable', 'string', 'max:100'],
                'files' => ['required', 'array', 'min:1', 'max:25'],
                'files.*.name' => ['required', 'string', 'max:255'],
                'files.*.size' => ['required', 'integer', 'min:1', 'max:20971520'],
            ],
            [
                'files.max' => 'Upload at most 25 images per request.',
                'files.*.size.max' => 'Each image must be 20 MB or smaller.',
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();
        $rowError = $this->summaryRowIdentityError($data);
        if ($rowError !== null) {
            return response()->json(['status' => 'error', 'message' => $rowError], 422);
        }

        try {
            $this->summaryPhotoService->resolveSummaryRow(
                $order,
                (string) ($data['serial_number'] ?? ''),
                (string) ($data['order_id'] ?? ''),
            );
        } catch (\RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 404);
        }

        $filesMeta = $data['files'];
        $allowed = '/\.(jpe?g|png|webp|gif|heic|heif)$/i';
        foreach ($filesMeta as $row) {
            $name = (string) ($row['name'] ?? '');
            if ($name === '' || ! preg_match($allowed, $name)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Photo filenames must end with .jpg, .jpeg, .png, .webp, .gif, .heic, or .heif.',
                ], 422);
            }
        }

        try {
            $uploads = $this->summaryPhotoService->presignPhotoUploads($order, $filesMeta);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to create upload URLs.',
            ], 500);
        }

        if ($uploads === []) {
            return response()->json([
                'status' => 'error',
                'message' => 'No upload URLs were generated.',
            ], 422);
        }

        return response()->json([
            'status' => 'ok',
            'data' => ['uploads' => $uploads],
        ]);
    }

    public function registerSummaryRowPhotos(Request $request, ErpOrder $order)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'serial_number' => ['nullable', 'string', 'max:150'],
                'order_id' => ['nullable', 'string', 'max:100'],
                'rows' => ['required', 'array', 'min:1', 'max:25'],
                'rows.*.path' => ['required', 'string', 'max:512'],
                'rows.*.name' => ['required', 'string', 'max:255'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();
        $rowError = $this->summaryRowIdentityError($data);
        if ($rowError !== null) {
            return response()->json(['status' => 'error', 'message' => $rowError], 422);
        }

        $rowsIn = $data['rows'];
        $prefix = 'orders/'.$order->id.'/';
        $newRows = [];
        foreach ($rowsIn as $row) {
            $path = $this->certificateService->normalizeCertificateObjectPath((string) $row['path']);
            if ($path === '' || ! str_starts_with($path, $prefix) || ! str_contains($path, '-summary-')) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid summary photo path for this order.',
                ], 422);
            }
            if (! $this->summaryPhotoService->photoExists($path)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Upload did not arrive in storage yet (check S3 CORS or retry).',
                ], 422);
            }
            $newRows[] = [
                'name' => (string) $row['name'],
                'path' => $path,
                'url' => null,
            ];
        }

        try {
            $result = $this->summaryPhotoService->appendPhotosToRow(
                $order,
                (string) ($data['serial_number'] ?? ''),
                (string) ($data['order_id'] ?? ''),
                $newRows,
            );
        } catch (\RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 404);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to register summary photos.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ], 201);
    }

    public function deleteSummaryRowPhoto(Request $request, ErpOrder $order, int $photoIndex)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'serial_number' => ['nullable', 'string', 'max:150'],
                'order_id' => ['nullable', 'string', 'max:100'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $data = $validator->validated();
        $rowError = $this->summaryRowIdentityError($data);
        if ($rowError !== null) {
            return response()->json(['status' => 'error', 'message' => $rowError], 422);
        }

        try {
            $result = $this->summaryPhotoService->removePhotoAtIndex(
                $order,
                (string) ($data['serial_number'] ?? ''),
                (string) ($data['order_id'] ?? ''),
                $photoIndex,
            );
        } catch (\RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 404);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to remove summary photo.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => $result['merged'],
            'order' => $this->orderForResponse($result['order']->fresh() ?? $result['order']),
        ]);
    }

    public function summaryRowPhotoLink(Request $request, ErpOrder $order, int $photoIndex)
    {
        $validator = Validator::make(
            $request->all(),
            [
                'serial_number' => ['nullable', 'string', 'max:150'],
                'order_id' => ['nullable', 'string', 'max:100'],
            ],
        );

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $data = $validator->validated();
        $rowError = $this->summaryRowIdentityError($data);
        if ($rowError !== null) {
            return response()->json(['status' => 'error', 'message' => $rowError], 422);
        }

        $resolved = $this->resolveSummaryRowPhoto($order, (string) ($data['serial_number'] ?? ''), (string) ($data['order_id'] ?? ''), $photoIndex);
        if ($resolved === null) {
            return response()->json([
                'status' => 'error',
                'message' => 'Summary photo not found.',
            ], 404);
        }

        ['photo' => $photo, 'path' => $path] = $resolved;
        $displayName = trim((string) ($photo['name'] ?? 'photo.jpg'));
        $download = (string) $request->query('download', '') === '1';

        try {
            $url = $this->summaryPhotoService->accessiblePhotoUrl($path, $displayName, $download);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'status' => 'error',
                'message' => 'Unable to generate file link.',
            ], 500);
        }

        return response()->json([
            'status' => 'ok',
            'data' => ['url' => $url],
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function summaryRowIdentityError(array $data): ?string
    {
        $serial = trim((string) ($data['serial_number'] ?? ''));
        $orderId = trim((string) ($data['order_id'] ?? ''));
        if ($serial === '' && $orderId === '') {
            return 'serial_number or order_id is required to identify the row.';
        }

        return null;
    }

    /**
     * @return array{photo: array<string, mixed>, path: string}|null
     */
    private function resolveSummaryRowPhoto(
        ErpOrder $order,
        string $serialNumber,
        string $orderId,
        int $photoIndex,
    ): ?array {
        try {
            $resolved = $this->summaryPhotoService->resolveSummaryRow($order, $serialNumber, $orderId);
        } catch (\RuntimeException) {
            return null;
        }

        $photos = $this->summaryPhotoService->normalizePhotos((array) ($resolved['summary']['pictures'] ?? []));
        if (! array_key_exists($photoIndex, $photos)) {
            return null;
        }

        $photo = (array) $photos[$photoIndex];
        $path = trim((string) ($photo['path'] ?? ''));
        if ($path === '' || ! $this->summaryPhotoService->photoExists($path)) {
            return null;
        }

        return ['photo' => $photo, 'path' => $path];
    }

    /**
     * Optional ERP pickup fields: digits-only count; weight digits with optional one decimal point (no signs / scientific notation).
     */
    /**
     * Users with only per-page status permissions may PATCH workflow status fields, not full order edits.
     */
    private function enforceLimitedOrderPatchScope(Request $request, array $data): ?\Illuminate\Http\JsonResponse
    {
        $user = $request->user();
        if (! $user || $user->can('orders.edit')) {
            return null;
        }

        $allowedTopKeys = [
            'status',
            'statuses',
            'current_statuses',
            'complete_serialization',
            'lock_rough_summary',
            'lock_summary_table',
            'lock_services_selection',
        ];
        $allowedInventoryDetailKeys = [];

        $hasPatchAccess = false;
        foreach (ErpStatusUpdatePermissions::ALL as $permission) {
            if ($user->can($permission)) {
                $hasPatchAccess = true;
                break;
            }
        }

        foreach (ErpOrderDetailEditPermissions::ALL as $permission) {
            if (! $user->can($permission)) {
                continue;
            }
            $hasPatchAccess = true;
            $allowedTopKeys = array_merge(
                $allowedTopKeys,
                ErpOrderDetailEditPermissions::TOP_LEVEL_KEYS[$permission] ?? [],
            );
            $allowedInventoryDetailKeys = array_merge(
                $allowedInventoryDetailKeys,
                ErpOrderDetailEditPermissions::INVENTORY_DETAIL_KEYS[$permission] ?? [],
            );
        }

        if (! $hasPatchAccess) {
            return response()->json([
                'status' => 'error',
                'message' => 'You do not have permission to edit this order.',
            ], 403);
        }

        $allowedTopKeys = array_values(array_unique($allowedTopKeys));
        $allowedInventoryDetailKeys = array_values(array_unique($allowedInventoryDetailKeys));

        if ($allowedInventoryDetailKeys !== []) {
            $allowedTopKeys[] = 'inventory_detail';
            $allowedTopKeys = array_values(array_unique($allowedTopKeys));
        }

        if (array_key_exists('inventory_detail', $data)) {
            $inventoryDetail = (array) $data['inventory_detail'];
            $extraInventoryKeys = array_diff(array_keys($inventoryDetail), $allowedInventoryDetailKeys);
            if ($extraInventoryKeys !== []) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'You do not have permission to edit this order. Status updates only.',
                ], 403);
            }
        }

        $extraTopKeys = array_diff(array_keys($data), $allowedTopKeys);
        if ($extraTopKeys !== []) {
            return response()->json([
                'status' => 'error',
                'message' => 'You do not have permission to edit this order. Status updates only.',
            ], 403);
        }

        return null;
    }

    /**
     * Maps a workflow status to the per-leaf update permission that owns it.
     */
    private function statusUpdatePermission(string $status): ?string
    {
        return match (true) {
            $status === 'scheduled' => 'inbound.dock_received.update',
            $status === 'serialization_pending' => 'inbound.pending.update',
            $status === 'serialization_in_progress' => 'inbound.sorting_in_progress.update',
            $status === 'serialization_completed' => 'inbound.sorting_complete.update',
            str_starts_with($status, 'data_wipe_') => 'itad.data_wipe.update',
            str_starts_with($status, 'physical_destruction_') => 'itad.physical_destruction.update',
            str_starts_with($status, 'buyback_') => 'itad.buyback.update',
            str_starts_with($status, 'itad_serialization_') => 'itad.serialization.update',
            default => null,
        };
    }

    /**
     * Sorting Complete requires rough weight to be locked first.
     */
    private function enforceSortingCompleteRoughWeightLocked(ErpOrder $order, array $data): ?\Illuminate\Http\JsonResponse
    {
        $existing = $this->collectWorkflowStatusKeys($order);
        $incoming = $this->collectIncomingWorkflowStatusKeys($data);

        if (! isset($incoming['serialization_completed']) || isset($existing['serialization_completed'])) {
            return null;
        }

        $roughSummary = $this->normalizeRoughSummary(
            (array) data_get($order->crm_payload_json, 'inventory_detail.rough_summary', []),
        );
        if (trim((string) ($roughSummary['locked_at'] ?? '')) !== '') {
            return null;
        }

        return response()->json([
            'status' => 'error',
            'message' => 'Rough Weight Estimate must be locked before this order can move to Sorting Complete.',
        ], 422);
    }

    /** @return array<string, true> */
    private function collectWorkflowStatusKeys(ErpOrder $order): array
    {
        $existing = [];
        if (is_array($order->current_statuses)) {
            foreach ($order->current_statuses as $v) {
                if (is_string($v) && $v !== '') {
                    $existing[$v] = true;
                }
            }
        }
        if (is_array($order->statuses)) {
            foreach ($order->statuses as $v) {
                if (is_string($v) && $v !== '') {
                    $existing[$v] = true;
                }
            }
        }
        if ($order->status) {
            $cur = $order->status instanceof ErpOrderStatus ? $order->status->value : (string) $order->status;
            if ($cur !== '') {
                $existing[$cur] = true;
            }
        }

        return $existing;
    }

    /** @return array<string, true> */
    private function collectIncomingWorkflowStatusKeys(array $data): array
    {
        $incoming = [];
        if (array_key_exists('current_statuses', $data) && is_array($data['current_statuses'])) {
            foreach ($data['current_statuses'] as $v) {
                if (is_string($v) && $v !== '') {
                    $incoming[$v] = true;
                }
            }
        }
        if (array_key_exists('statuses', $data) && is_array($data['statuses'])) {
            foreach ($data['statuses'] as $v) {
                if (is_string($v) && $v !== '') {
                    $incoming[$v] = true;
                }
            }
        }
        if (array_key_exists('status', $data) && is_string($data['status'] ?? null) && $data['status'] !== '') {
            $incoming[$data['status']] = true;
        }

        return $incoming;
    }

    /**
     * Rejects status changes the user lacks the matching per-leaf `.update` permission for.
     * Super Admin passes via Gate::before. Only newly added statuses are gated.
     */
    private function enforceStatusUpdatePermissions(Request $request, ErpOrder $order, array $data): ?\Illuminate\Http\JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            return null;
        }

        $existing = [];
        if (is_array($order->current_statuses)) {
            foreach ($order->current_statuses as $v) {
                if (is_string($v) && $v !== '') {
                    $existing[$v] = true;
                }
            }
        }
        if (is_array($order->statuses)) {
            foreach ($order->statuses as $v) {
                if (is_string($v) && $v !== '') {
                    $existing[$v] = true;
                }
            }
        }
        if ($order->status) {
            $cur = $order->status instanceof ErpOrderStatus ? $order->status->value : (string) $order->status;
            if ($cur !== '') {
                $existing[$cur] = true;
            }
        }

        $incoming = [];
        if (array_key_exists('current_statuses', $data) && is_array($data['current_statuses'])) {
            foreach ($data['current_statuses'] as $v) {
                if (is_string($v) && $v !== '') {
                    $incoming[$v] = true;
                }
            }
        }
        if (array_key_exists('statuses', $data) && is_array($data['statuses'])) {
            foreach ($data['statuses'] as $v) {
                if (is_string($v) && $v !== '') {
                    $incoming[$v] = true;
                }
            }
        }
        if (array_key_exists('status', $data) && is_string($data['status'] ?? null) && $data['status'] !== '') {
            $incoming[$data['status']] = true;
        }

        $requiredPermissions = [];
        foreach (array_keys($incoming) as $status) {
            if (isset($existing[$status])) {
                continue;
            }
            $permission = $this->statusUpdatePermission($status);
            if ($permission !== null) {
                $requiredPermissions[$permission] = true;
            }
        }

        // Serialization / lock flags map to the owning section or workflow permission.
        if (! empty($data['lock_services_selection'])) {
            $requiredPermissions['orders.detail.services.edit'] = true;
        }
        if (! empty($data['lock_summary_table'])) {
            if (! ErpOrderDetailEditPermissions::userCanEditSummaryTable($user)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'You do not have permission to update this status.',
                ], 403);
            }
        }
        if (! empty($data['lock_rough_summary'])) {
            if (! ErpOrderDetailEditPermissions::userCanEditRoughWeight($user)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'You do not have permission to lock rough weight.',
                ], 403);
            }
        }
        if (! empty($data['unlock_summary_table']) || ! empty($data['unlock_rough_summary'])) {
            if (! ($user instanceof User && $user->isSuperAdmin())) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Only Super Admin can unlock order tables.',
                ], 403);
            }
        }
        if (! empty($data['complete_serialization'])) {
            if (isset($incoming['serialization_completed'])) {
                $requiredPermissions['inbound.sorting_complete.update'] = true;
            } else {
                $requiredPermissions['itad.serialization.update'] = true;
            }
        }

        foreach (array_keys($requiredPermissions) as $permission) {
            if ($user->can('orders.edit') || $user->can($permission)) {
                continue;
            }
            return response()->json([
                'status' => 'error',
                'message' => 'You do not have permission to update this status.',
            ], 403);
        }

        return null;
    }

    private function validateErpOptionalPickupPlainNumberInputs(Request $request): ?\Illuminate\Http\JsonResponse
    {
        if ($request->exists('pickup_inbound_count')) {
            $raw = $request->input('pickup_inbound_count');
            if ($raw !== null && $raw !== '') {
                if (is_string($raw)) {
                    $t = trim($raw);
                    if ($t === '' || ! preg_match('/^(?:0|[1-9]\d*)$/', $t)) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Number of pallets / bins must be a whole number (digits only). Leave blank if not used.',
                        ], 422);
                    }
                } elseif (is_int($raw)) {
                    if ($raw < 0) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Number of pallets / bins cannot be negative.',
                        ], 422);
                    }
                } elseif (is_float($raw)) {
                    if ($raw < 0 || floor($raw) !== $raw) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Number of pallets / bins must be a whole number without decimals.',
                        ], 422);
                    }
                } else {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Number of pallets / bins is invalid.',
                    ], 422);
                }
            }
        }

        if ($request->exists('pickup_total_weight_lbs')) {
            $raw = $request->input('pickup_total_weight_lbs');
            if ($raw !== null && $raw !== '') {
                if (is_string($raw)) {
                    $t = trim($raw);
                    if (strpbrk($t, '+-eE') !== false) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Total weight must be digits with an optional decimal point (no +/− or scientific notation).',
                        ], 422);
                    }
                    if (! preg_match('/^\d+(?:\.\d+)?$/', $t)) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Total weight must use digits only (e.g. 1250 or 125.5). Leave blank if not used.',
                        ], 422);
                    }
                } elseif (is_int($raw) || is_float($raw)) {
                    if (! is_finite((float) $raw) || (float) $raw < 0) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Total weight cannot be negative.',
                        ], 422);
                    }
                    $str = (string) $raw;
                    if (str_contains($str, 'e') || str_contains($str, 'E')) {
                        return response()->json([
                            'status' => 'error',
                            'message' => 'Total weight cannot use scientific notation.',
                        ], 422);
                    }
                } else {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Total weight is invalid.',
                    ], 422);
                }
            }
        }

        return null;
    }

    /**
     * @return array{certificate: array<string, mixed>, path: string}|null
     */
    private function resolveCertificateRow(ErpOrder $order, int $certificateIndex): ?array
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $certificates = $this->certificateService->normalizeCertificates((array) ($inventoryDetail['certificates'] ?? []));

        if (! array_key_exists($certificateIndex, $certificates)) {
            return null;
        }

        $certificate = (array) $certificates[$certificateIndex];
        $path = trim((string) ($certificate['path'] ?? ''));
        if ($path === '' || ! $this->certificateService->certificateExists($path)) {
            return null;
        }

        return ['certificate' => $certificate, 'path' => $path];
    }

    private function certificateMissingMessage(ErpOrder $order, int $certificateIndex): string
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $certificates = $this->certificateService->normalizeCertificates((array) ($inventoryDetail['certificates'] ?? []));

        if (! array_key_exists($certificateIndex, $certificates)) {
            return 'Certificate not found.';
        }

        return 'Certificate file is missing.';
    }

    /**
     * @param  array<int, mixed>  $rows
     * @return array<int, array{order_number: string, device_type: string, count: string, weight_lbs: string}>
     */
    private function normalizeSimpleSummaryRows(array $rows): array
    {
        $out = [];
        foreach ($rows as $row) {
            if (! is_array($row)) {
                continue;
            }
            $out[] = [
                'order_number' => trim((string) ($row['order_number'] ?? '')),
                'device_type' => trim((string) ($row['device_type'] ?? '')),
                'count' => trim((string) ($row['count'] ?? '')),
                'weight_lbs' => trim((string) ($row['weight_lbs'] ?? '')),
            ];
        }

        return $out;
    }

    /**
     * Optional quick estimate: device types + counts; each line chooses settings-based lbs or manual lbs.
     *
     * @param  array<string, mixed>  $raw
     * @return array{lines: array<int, array{device_type: string, count: string, weight_lbs: string, weight_mode: string}>}
     */
    private function normalizeRoughSummary(array $raw): array
    {
        $legacyGlobal = strtolower(trim((string) ($raw['weight_mode'] ?? 'settings')));
        if (! in_array($legacyGlobal, ['settings', 'manual'], true)) {
            $legacyGlobal = 'settings';
        }
        $linesIn = array_values(array_filter((array) ($raw['lines'] ?? []), 'is_array'));
        $lines = [];
        foreach ($linesIn as $row) {
            $deviceType = trim((string) ($row['device_type'] ?? ''));
            $count = trim((string) ($row['count'] ?? ''));
            $weightLbs = trim((string) ($row['weight_lbs'] ?? ''));
            if ($deviceType === '' && $count === '' && $weightLbs === '') {
                continue;
            }
            $lineMode = strtolower(trim((string) ($row['weight_mode'] ?? '')));
            if (! in_array($lineMode, ['settings', 'manual'], true)) {
                $lineMode = $legacyGlobal;
            }
            $lines[] = [
                'device_type' => $deviceType,
                'count' => $count,
                'weight_lbs' => $weightLbs,
                'weight_mode' => $lineMode,
            ];
        }

        $result = [
            'lines' => $lines,
        ];
        $lockedAt = trim((string) ($raw['locked_at'] ?? ''));
        if ($lockedAt !== '') {
            $result['locked_at'] = $lockedAt;
            $lockedBy = $raw['locked_by'] ?? null;
            if (is_array($lockedBy)) {
                $result['locked_by'] = [
                    'id' => $lockedBy['id'] ?? null,
                    'name' => trim((string) ($lockedBy['name'] ?? '')),
                    'email' => trim((string) ($lockedBy['email'] ?? '')),
                ];
            }
        }

        return $result;
    }

    /**
     * @param  array{lines: array<int, array<string, string>>}  $normalized
     */
    private function roughSummaryHasValidLines(array $normalized): bool
    {
        foreach ((array) ($normalized['lines'] ?? []) as $line) {
            if (! is_array($line)) {
                continue;
            }
            $deviceType = trim((string) ($line['device_type'] ?? ''));
            $count = trim((string) ($line['count'] ?? ''));
            if ($deviceType === '' || ! preg_match('/^\d{1,5}(?:\s*[A-Za-z][A-Za-z\s-]*)?$/i', $count)) {
                continue;
            }
            $mode = strtolower(trim((string) ($line['weight_mode'] ?? 'settings')));
            if ($mode === 'manual') {
                $weight = (float) ($line['weight_lbs'] ?? 0);
                if ($weight > 0) {
                    return true;
                }

                continue;
            }

            return true;
        }

        return false;
    }

    /**
     * @param  array{lines: array<int, array<string, string>>}  $normalized
     * @return array{lines: array<int, array<string, string>>, locked_at: string, locked_by: array<string, mixed>|null}
     */
    private function lockRoughSummary(array $normalized, $actingUser): array
    {
        $normalized['locked_at'] = now()->toIso8601String();
        $normalized['locked_by'] = $actingUser ? [
            'id' => $actingUser->id,
            'name' => $this->actingUserAuditLabel($actingUser),
            'email' => (string) $actingUser->email,
        ] : null;

        return $normalized;
    }

    /**
     * @param  array{lines?: array<int, array<string, string>>, locked_at?: string, locked_by?: array<string, mixed>|null}  $normalized
     * @return array{lines: array<int, array<string, string>>}
     */
    private function unlockRoughSummary(array $normalized): array
    {
        unset($normalized['locked_at'], $normalized['locked_by']);
        $normalized['lines'] = array_values((array) ($normalized['lines'] ?? []));

        return $normalized;
    }

    /**
     * @param  array<string, mixed>  $inventoryDetail
     * @return array{locked_at?: string, locked_by?: array<string, mixed>|null}
     */
    private function summaryTableLockFromOrder(ErpOrder $order, array $inventoryDetail): array
    {
        $lock = $this->normalizeSummaryTableLock((array) ($inventoryDetail['summary_table_lock'] ?? []));
        if (trim((string) ($lock['locked_at'] ?? '')) !== '') {
            return $lock;
        }

        if (! Schema::hasTable('erp_order_inventory_details')) {
            return [];
        }

        $row = DB::table('erp_order_inventory_details')
            ->where('erp_order_id', $order->id)
            ->first([
                'summary_table_locked_at',
                'summary_table_locked_by_id',
                'summary_table_locked_by_name',
                'summary_table_locked_by_email',
            ]);
        if (! $row?->summary_table_locked_at) {
            return [];
        }

        return [
            'locked_at' => (string) $row->summary_table_locked_at,
            'locked_by' => [
                'id' => $row->summary_table_locked_by_id,
                'name' => trim((string) ($row->summary_table_locked_by_name ?? '')),
                'email' => trim((string) ($row->summary_table_locked_by_email ?? '')),
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $inventoryDetail
     * @return array{lines: array<int, array<string, string>>, locked_at?: string, locked_by?: array<string, mixed>|null}
     */
    private function roughSummaryWithLockFallback(ErpOrder $order, array $inventoryDetail): array
    {
        $normalized = $this->normalizeRoughSummary((array) ($inventoryDetail['rough_summary'] ?? []));
        if (trim((string) ($normalized['locked_at'] ?? '')) !== '') {
            return $normalized;
        }

        if (! Schema::hasTable('erp_order_inventory_details')) {
            return $normalized;
        }

        $row = DB::table('erp_order_inventory_details')
            ->where('erp_order_id', $order->id)
            ->first([
                'rough_summary_locked_at',
                'rough_summary_locked_by_id',
                'rough_summary_locked_by_name',
                'rough_summary_locked_by_email',
            ]);
        if (! $row?->rough_summary_locked_at) {
            return $normalized;
        }

        $normalized['locked_at'] = (string) $row->rough_summary_locked_at;
        $normalized['locked_by'] = [
            'id' => $row->rough_summary_locked_by_id,
            'name' => trim((string) ($row->rough_summary_locked_by_name ?? '')),
            'email' => trim((string) ($row->rough_summary_locked_by_email ?? '')),
        ];

        return $normalized;
    }

    /**
     * @param  array<string, mixed>  $raw
     * @return array{locked_at?: string, locked_by?: array<string, mixed>|null}
     */
    private function normalizeSummaryTableLock(array $raw): array
    {
        $lockedAt = trim((string) ($raw['locked_at'] ?? ''));
        if ($lockedAt === '') {
            return [];
        }
        $result = ['locked_at' => $lockedAt];
        $lockedBy = $raw['locked_by'] ?? null;
        if (is_array($lockedBy)) {
            $result['locked_by'] = [
                'id' => $lockedBy['id'] ?? null,
                'name' => trim((string) ($lockedBy['name'] ?? '')),
                'email' => trim((string) ($lockedBy['email'] ?? '')),
            ];
        }

        return $result;
    }

    /**
     * @param  array{locked_at?: string, locked_by?: array<string, mixed>|null}  $existing
     * @return array{locked_at: string, locked_by: array<string, mixed>|null}
     */
    private function lockSummaryTableRecord(array $existing, $actingUser): array
    {
        $existing['locked_at'] = now()->toIso8601String();
        $existing['locked_by'] = $actingUser ? [
            'id' => $actingUser->id,
            'name' => $this->actingUserAuditLabel($actingUser),
            'email' => (string) $actingUser->email,
        ] : null;

        return $existing;
    }

    /**
     * @param  array<string, mixed>  $inventoryDetail
     */
    private function summaryTableHasContent(array $inventoryDetail, string $summaryLayout): bool
    {
        if ($summaryLayout === 'simple') {
            foreach ((array) ($inventoryDetail['simple_summary'] ?? []) as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $deviceType = trim((string) ($row['device_type'] ?? ''));
                $count = trim((string) ($row['count'] ?? ''));
                $weight = (float) ($row['weight_lbs'] ?? 0);
                if ($deviceType !== '' && $count !== '' && $weight > 0) {
                    return true;
                }
            }

            return false;
        }

        foreach ((array) ($inventoryDetail['devices'] ?? []) as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            $inventoryType = trim((string) ($device['inventory_type'] ?? $summary['device_type'] ?? ''));
            $orderId = trim((string) ($summary['order_id'] ?? ''));
            $serial = trim((string) ($summary['serial_number'] ?? ''));
            if ($inventoryType !== '' || $orderId !== '' || $serial !== '') {
                return true;
            }
        }

        return false;
    }

    private function preserveMarketplacePkFieldsOnSummary(array $existingSummary, array $normalizedSummary): array
    {
        foreach ($this->marketplacePreservedSummaryFields() as $field) {
            if (array_key_exists($field, $existingSummary)) {
                $normalizedSummary[$field] = $existingSummary[$field];
            }
        }

        return $normalizedSummary;
    }

    private function preserveMarketplacePkFieldsOnDeviceSummaries(array $existingDevices, array $normalizedDevices): array
    {
        $existingByKey = [];
        foreach ($existingDevices as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            $key = $this->marketplaceSummaryRowMatchKey($summary);
            if ($key !== '') {
                $existingByKey[$key] = $summary;
            }
        }

        foreach ($normalizedDevices as $index => $device) {
            if (! is_array($device)) {
                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            $key = $this->marketplaceSummaryRowMatchKey($summary);
            if ($key === '' || ! isset($existingByKey[$key])) {
                continue;
            }
            foreach ($this->marketplacePreservedSummaryFields() as $field) {
                if (array_key_exists($field, $existingByKey[$key])) {
                    $summary[$field] = $existingByKey[$key][$field];
                }
            }
            $normalizedDevices[$index]['summary'] = $summary;
        }

        return $normalizedDevices;
    }

    /**
     * @return list<string>
     */
    private function marketplacePreservedSummaryFields(): array
    {
        return array_values(array_unique(array_merge(
            self::MARKETPLACE_PK_SUMMARY_FIELDS,
            self::MARKETPLACE_WORKFLOW_SUMMARY_FIELDS,
        )));
    }

    private function marketplaceSummaryRowMatchKey(array $summary): string
    {
        $serial = strtolower(trim((string) ($summary['serial_number'] ?? '')));
        if ($serial !== '') {
            return 'serial:'.$serial;
        }
        $orderId = strtolower(trim((string) ($summary['order_id'] ?? '')));
        if ($orderId !== '') {
            return 'order:'.$orderId;
        }

        return '';
    }

    private function normalizeInventorySummary(array $existingSummary, array $incomingSummary, array $summaryFields): array
    {
        $normalizedSummary = [];
        foreach ($summaryFields as $field) {
            $normalizedSummary[$field] = array_key_exists($field, $incomingSummary)
                ? trim((string) ($incomingSummary[$field] ?? ''))
                : trim((string) ($existingSummary[$field] ?? ''));
        }
        // pk_date is a free-form marketplace label — never run through wipe/schedule date normalization.
        $normalizedSummary['data_wipe_enabled'] = array_key_exists('data_wipe_enabled', $incomingSummary)
            ? (bool) $incomingSummary['data_wipe_enabled']
            : (bool) ($existingSummary['data_wipe_enabled'] ?? false);
        $normalizedSummary['data_wipe_calendar'] = array_key_exists('data_wipe_calendar', $incomingSummary)
            ? $this->normalizeWipeCalendarDate($incomingSummary['data_wipe_calendar'] ?? null)
            : $this->normalizeWipeCalendarDate($existingSummary['data_wipe_calendar'] ?? null);
        $normalizedSummary['pictures'] = $this->summaryPhotoService->normalizePhotos(
            array_key_exists('pictures', $incomingSummary)
                ? (array) ($incomingSummary['pictures'] ?? [])
                : (array) ($existingSummary['pictures'] ?? [])
        );
        $normalizedSummary['marketplace_adjustments'] = $this->normalizeMarketplaceAdjustments(
            array_key_exists('marketplace_adjustments', $incomingSummary)
                ? (array) ($incomingSummary['marketplace_adjustments'] ?? [])
                : (array) ($existingSummary['marketplace_adjustments'] ?? [])
        );

        return $normalizedSummary;
    }

    /**
     * @param  array<int, mixed>  $items
     * @return array<int, array{id: string, label: string, value: string, enabled: bool, custom: bool}>
     */
    private function normalizeMarketplaceAdjustments(array $items): array
    {
        $normalized = [];
        $seen = [];

        foreach ($items as $index => $item) {
            if (! is_array($item)) {
                continue;
            }

            $label = trim((string) ($item['label'] ?? ''));
            $id = strtolower(trim((string) ($item['id'] ?? '')));
            $custom = (bool) ($item['custom'] ?? false);
            $value = trim((string) ($item['value'] ?? ''));
            $enabled = (bool) ($item['enabled'] ?? false);

            $baseLabel = match ($id) {
                'processor' => 'processor',
                'ram' => 'ram',
                'gpu' => 'gpu',
                'ssd' => 'ssd',
                'notes' => 'notes',
                default => $label,
            };
            $label = trim((string) $baseLabel);
            if ($label !== '' && ! preg_match('/^market\s+place\b/i', $label)) {
                $label = 'Market place '.$label;
            }
            if ($label === '') {
                continue;
            }
            if ($id === '') {
                $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $label) ?: '');
                $id = ($custom ? 'custom-' : '').trim($slug, '-');
            }
            if ($id === '') {
                $id = 'custom-'.$index;
                $custom = true;
            }
            if (isset($seen[$id])) {
                continue;
            }
            $seen[$id] = true;

            if (! $enabled && $value === '') {
                continue;
            }

            $normalized[] = [
                'id' => substr($id, 0, 80),
                'label' => substr($label, 0, 80),
                'value' => substr($value, 0, 500),
                'enabled' => $enabled,
                'custom' => $custom,
            ];
        }

        return $normalized;
    }

    /**
     * Accept Excel / US datetime strings and store as Y-m-d for summary wipe dates.
     */
    private function normalizeMarketplaceShipmentDate(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        $normalized = $this->normalizeWipeCalendarDate($value);
        if ($normalized !== null) {
            return $normalized;
        }

        $fallback = trim((string) $value);

        return $fallback !== '' ? substr($fallback, 0, 50) : null;
    }

    private function nullableSummaryTimestamp(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return null;
        }

        try {
            return \Illuminate\Support\Carbon::parse($trimmed)->toDateTimeString();
        } catch (\Throwable) {
            return null;
        }
    }

    private function nullableSummaryString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed !== '' ? $trimmed : null;
    }

    private function normalizeWipeCalendarDate(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        $s = trim((string) $value);
        if ($s === '') {
            return null;
        }

        $iso = $this->isoDateFromParts($s);
        if ($iso !== null) {
            return $iso;
        }

        if (preg_match(
            '/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)?/i',
            $s,
            $m
        )) {
            $year = (int) $m[3];
            if ($year < 100) {
                $year += $year < 50 ? 2000 : 1900;
            }
            $iso = $this->isoDateFromParts(sprintf('%d-%d-%d', $year, (int) $m[1], (int) $m[2]));
            if ($iso !== null) {
                return $iso;
            }
        }

        if (is_numeric($s) && (float) $s >= 30000) {
            $unix = (int) round(((float) $s - 25569) * 86400);

            return gmdate('Y-m-d', $unix) ?: null;
        }

        $ts = strtotime($s);
        if ($ts !== false) {
            $formatted = date('Y-m-d', $ts);
            $y = (int) date('Y', $ts);
            if ($y >= 1980 && $y <= 2100 && $formatted !== '1900-01-18') {
                return $formatted;
            }
        }

        return null;
    }

    /**
     * @param  string  $yearMonthDay  "Y-M-D" numeric parts (may be Y-D-M from bad legacy imports)
     */
    private function isoDateFromParts(string $yearMonthDay): ?string
    {
        if (preg_match('/^(\d{4})-(\d{1,2})-(\d{1,2})$/', $yearMonthDay, $m)) {
            $y = (int) $m[1];
            $a = (int) $m[2];
            $b = (int) $m[3];
            if ($y < 1980 || $y > 2100) {
                return null;
            }
            $month = $a;
            $day = $b;
            if ($a > 12 && $b >= 1 && $b <= 12) {
                $day = $a;
                $month = $b;
            } elseif ($b > 12 && $a >= 1 && $a <= 12) {
                $month = $a;
                $day = $b;
            }
            if ($month < 1 || $month > 12 || $day < 1 || $day > 31) {
                return null;
            }

            return sprintf('%04d-%02d-%02d', $y, $month, $day);
        }

        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $yearMonthDay, $m)) {
            return $this->isoDateFromParts(sprintf('%d-%d-%d', (int) $m[1], (int) $m[2], (int) $m[3]));
        }

        return null;
    }

    private function buildManualPayload(
        array $existingManual,
        array $data,
        string $summary,
        string $notes,
        array $services,
        array $serializationServices,
        bool $recordServicesSelectionUpdate,
        bool $lockServicesSelection,
        bool $existingServicesSelectionLocked,
        $actingUser,
    ): array {
        $manualPayload = array_merge($existingManual, [
            'summary' => $summary !== '' ? $summary : (string) ($existingManual['summary'] ?? ''),
            'notes' => $notes !== '' ? $notes : (string) ($existingManual['notes'] ?? ''),
            'services' => array_key_exists('services', $data)
                ? $services
                : (array) ($existingManual['services'] ?? []),
            'serialization_services' => array_key_exists('serialization_services', $data)
                ? $serializationServices
                : (array) ($existingManual['serialization_services'] ?? []),
        ]);

        $existingLock = $this->normalizeServicesSelectionLock((array) ($existingManual['services_selection_lock'] ?? []));

        if ($existingServicesSelectionLocked) {
            $manualPayload['services_selection_lock'] = $existingLock;
        } elseif ($lockServicesSelection) {
            $manualPayload['services_selection_lock'] = $this->lockServicesSelectionRecord($existingLock, $actingUser);
        }

        if ($recordServicesSelectionUpdate && $actingUser) {
            $manualPayload['services_selection_updated_at'] = now()->toIso8601String();
            $manualPayload['services_selection_updated_by'] = [
                'id' => $actingUser->id,
                'name' => $this->actingUserAuditLabel($actingUser),
                'email' => (string) $actingUser->email,
            ];
        }

        return $manualPayload;
    }

    private function servicesSelectionIsLocked(array $manual): bool
    {
        return trim((string) data_get($manual, 'services_selection_lock.locked_at', '')) !== '';
    }

    /**
     * @param  array<string, mixed>  $existing
     * @return array{locked_at: string, locked_by: array<string, mixed>|null}
     */
    private function normalizeServicesSelectionLock(array $existing): array
    {
        $lockedAt = trim((string) ($existing['locked_at'] ?? ''));
        if ($lockedAt === '') {
            return [];
        }
        $result = ['locked_at' => $lockedAt];
        $lockedBy = $existing['locked_by'] ?? null;
        if (is_array($lockedBy)) {
            $result['locked_by'] = [
                'id' => $lockedBy['id'] ?? null,
                'name' => trim((string) ($lockedBy['name'] ?? '')),
                'email' => trim((string) ($lockedBy['email'] ?? '')),
            ];
        }

        return $result;
    }

    /**
     * @param  array<string, mixed>  $existing
     * @return array{locked_at: string, locked_by: array<string, mixed>|null}
     */
    private function lockServicesSelectionRecord(array $existing, $actingUser): array
    {
        $existing['locked_at'] = now()->toIso8601String();
        $existing['locked_by'] = $actingUser ? [
            'id' => $actingUser->id,
            'name' => $this->actingUserAuditLabel($actingUser),
            'email' => (string) $actingUser->email,
        ] : null;

        return $existing;
    }

    /**
     * @return array<string, string>
     */
    private function resolveOrderCurrentStatuses(ErpOrder $order): array
    {
        if (is_array($order->current_statuses) && $order->current_statuses !== []) {
            return $this->orderStatusService->normalizeCurrentStatuses((array) $order->current_statuses);
        }

        return $this->orderStatusService->currentStatusesFromFlat(
            is_array($order->statuses) && $order->statuses !== []
                ? $order->statuses
                : [
                    $order->status instanceof ErpOrderStatus
                        ? $order->status->value
                        : (string) ($order->status ?? ErpOrderStatus::Scheduled->value),
                ],
        );
    }

    /**
     * @param  array<string, string>  $existingCurrentStatuses
     */
    private function orderHasArrivedAtSerialization(ErpOrder $order, array $existingCurrentStatuses): bool
    {
        $serialization = $existingCurrentStatuses[ErpOrderStatusService::TRACK_SERIALIZATION] ?? null;
        if ($serialization === null || $serialization === '') {
            return false;
        }

        return in_array($serialization, [
            ErpOrderStatus::SerializationPending->value,
            ErpOrderStatus::SerializationInProgress->value,
            ErpOrderStatus::SerializationCompleted->value,
        ], true);
    }

    /**
     * Stores a compact per-track "last changed by" snapshot beside the order payload so order detail can show it
     * without querying the full activity log on every order load.
     */
    private function mergeCurrentStatusActivity(array $existing, array $from, array $to, $actingUser): array
    {
        $activity = [];
        foreach (ErpOrderStatusService::TRACKS as $track) {
            if (! is_array($existing[$track] ?? null)) {
                continue;
            }
            $row = (array) $existing[$track];
            $activity[$track] = [
                'status' => trim((string) ($row['status'] ?? '')),
                'updated_at' => trim((string) ($row['updated_at'] ?? '')),
                'updated_by' => is_array($row['updated_by'] ?? null) ? (array) $row['updated_by'] : null,
            ];
        }

        $now = now()->toIso8601String();
        foreach ($this->changedStatusTracks($from, $to) as $track) {
            $status = trim((string) ($to[$track] ?? ''));
            if ($status === '') {
                unset($activity[$track]);

                continue;
            }

            $activity[$track] = [
                'status' => $status,
                'updated_at' => $now,
                'updated_by' => $actingUser ? [
                    'id' => $actingUser->id,
                    'name' => $this->actingUserAuditLabel($actingUser),
                    'email' => (string) $actingUser->email,
                ] : null,
            ];
        }

        return $activity;
    }

    /**
     * @return array<int, string>
     */
    private function changedStatusTracks(array $from, array $to): array
    {
        $changed = [];
        foreach (ErpOrderStatusService::TRACKS as $track) {
            if (($from[$track] ?? null) !== ($to[$track] ?? null)) {
                $changed[] = $track;
            }
        }

        return $changed;
    }

    private function actingUserAuditLabel($actingUser): string
    {
        $name = trim((string) $actingUser->name);
        $email = trim((string) $actingUser->email);

        if ($name !== '' && method_exists($actingUser, 'getRoleNames')) {
            $roles = $actingUser->getRoleNames()->values()->all();
            if (! in_array($name, $roles, true)) {
                return $name;
            }
        } elseif ($name !== '') {
            return $name;
        }

        if ($email !== '') {
            return $email;
        }

        return $name;
    }

    /**
     * @return array{id: mixed, name: string, email: string}|null
     */
    private function actingUserAuditRecord($actingUser): ?array
    {
        if (! $actingUser) {
            return null;
        }

        return [
            'id' => $actingUser->id,
            'name' => $this->actingUserAuditLabel($actingUser),
            'email' => (string) $actingUser->email,
        ];
    }

    private function summaryRowMergeKey(array $summary, int $fallbackIndex = 0): string
    {
        $orderId = strtolower(trim((string) ($summary['order_id'] ?? '')));
        if ($orderId !== '') {
            return 'order:'.$orderId;
        }
        $serial = strtolower(trim((string) ($summary['serial_number'] ?? '')));
        if ($serial !== '') {
            return 'serial:'.$serial;
        }

        return 'idx:'.$fallbackIndex;
    }

    /**
     * @return array{inventory_type: string, inventory_number: string, summary: array<string, mixed>}|null
     */
    private function normalizeSummaryDeviceRow(mixed $device, int $index, array $summaryFields): ?array
    {
        if (! is_array($device)) {
            return null;
        }
        $incomingDeviceSummary = (array) ($device['summary'] ?? []);
        $normalizedDeviceSummary = $this->normalizeInventorySummary([], $incomingDeviceSummary, $summaryFields);
        $inventoryType = trim((string) ($device['inventory_type'] ?? $normalizedDeviceSummary['device_type'] ?? ''));
        $inventoryNumber = trim((string) ($device['inventory_number'] ?? ''));
        if ($inventoryType === '' && $inventoryNumber === '' && $normalizedDeviceSummary['order_id'] === '' && $normalizedDeviceSummary['serial_number'] === '') {
            return null;
        }
        $normalizedDeviceSummary['device_type'] = $normalizedDeviceSummary['device_type'] !== ''
            ? $normalizedDeviceSummary['device_type']
            : $inventoryType;

        return [
            'inventory_type' => $inventoryType,
            'inventory_number' => $inventoryNumber !== '' ? $inventoryNumber : (string) ($index + 1),
            'summary' => $normalizedDeviceSummary,
        ];
    }

    /**
     * @param  array<int, mixed>  $existingDevices
     * @param  array<int, array{inventory_type: string, inventory_number: string, summary: array<string, mixed>}>  $incomingDevices
     * @param  array<string, string>  $baselines
     * @param  list<string>  $deletedKeys
     * @return array{devices: array<int, array{inventory_type: string, inventory_number: string, summary: array<string, mixed>}>, preserved_keys: list<string>}
     */
    private function mergeSummaryTableDevices(
        array $existingDevices,
        array $incomingDevices,
        array $baselines,
        array $summaryFields,
        array $deletedKeys = [],
    ): array {
        if ($incomingDevices === []) {
            return ['devices' => [], 'preserved_keys' => []];
        }

        $preservedKeys = [];
        $deletedKeySet = array_fill_keys($deletedKeys, true);
        $existingNormalized = [];
        foreach ($existingDevices as $index => $device) {
            if (! is_array($device)) {
                continue;
            }
            $existingDeviceSummary = (array) ($device['summary'] ?? []);
            $normalizedDeviceSummary = $this->normalizeInventorySummary($existingDeviceSummary, [], $summaryFields);
            $inventoryType = trim((string) ($device['inventory_type'] ?? $normalizedDeviceSummary['device_type'] ?? ''));
            $inventoryNumber = trim((string) ($device['inventory_number'] ?? ''));
            if ($inventoryType === '' && $inventoryNumber === '' && $normalizedDeviceSummary['order_id'] === '' && $normalizedDeviceSummary['serial_number'] === '') {
                continue;
            }
            $normalizedDeviceSummary['device_type'] = $normalizedDeviceSummary['device_type'] !== ''
                ? $normalizedDeviceSummary['device_type']
                : $inventoryType;
            $existingNormalized[] = [
                'inventory_type' => $inventoryType,
                'inventory_number' => $inventoryNumber !== '' ? $inventoryNumber : (string) ($index + 1),
                'summary' => $normalizedDeviceSummary,
            ];
        }

        $incomingByKey = [];
        foreach ($incomingDevices as $index => $device) {
            $summary = (array) ($device['summary'] ?? []);
            $key = $this->summaryRowMergeKey($summary, $index);
            if ($key === '') {
                continue;
            }
            $incomingByKey[$key] = $device;
        }

        $merged = [];
        $usedIncoming = [];

        foreach ($existingNormalized as $index => $device) {
            $summary = (array) ($device['summary'] ?? []);
            $key = $this->summaryRowMergeKey($summary, $index);
            if ($key !== '' && isset($incomingByKey[$key])) {
                $incoming = $incomingByKey[$key];
                $incomingSummary = (array) ($incoming['summary'] ?? []);
                $baseline = trim((string) ($baselines[$key] ?? ''));
                $incomingFingerprint = $this->summaryRowContentFingerprint($incomingSummary, $summaryFields);
                $serverFingerprint = $this->summaryRowContentFingerprint($summary, $summaryFields);
                if ($baseline !== '' && $incomingFingerprint === $baseline && $serverFingerprint !== $baseline) {
                    $merged[] = $device;
                    $preservedKeys[] = $key;
                } else {
                    $merged[] = [
                        'inventory_type' => trim((string) ($incoming['inventory_type'] ?? '')) !== ''
                            ? trim((string) $incoming['inventory_type'])
                            : trim((string) ($device['inventory_type'] ?? '')),
                        'inventory_number' => trim((string) ($incoming['inventory_number'] ?? '')) !== ''
                            ? trim((string) $incoming['inventory_number'])
                            : trim((string) ($device['inventory_number'] ?? '')),
                        'summary' => $this->normalizeInventorySummary($summary, $incomingSummary, $summaryFields),
                    ];
                }
                $usedIncoming[$key] = true;
            } else {
                if ($key !== '' && isset($deletedKeySet[$key])) {
                    continue;
                }
                $baseline = trim((string) ($baselines[$key] ?? ''));
                $serverFingerprint = $this->summaryRowContentFingerprint($summary, $summaryFields);
                if ($baseline === '') {
                    // Another user added this row (e.g. CSV import) while this client was editing.
                    $merged[] = $device;
                    if ($key !== '') {
                        $preservedKeys[] = $key;
                    }
                } elseif ($serverFingerprint !== $baseline) {
                    $merged[] = $device;
                    if ($key !== '') {
                        $preservedKeys[] = $key;
                    }
                }
                // Baseline matches server and row omitted from payload: client deleted it intentionally.
            }
        }

        foreach ($incomingDevices as $index => $device) {
            $summary = (array) ($device['summary'] ?? []);
            $key = $this->summaryRowMergeKey($summary, $index);
            if ($key === '' || ! empty($usedIncoming[$key])) {
                continue;
            }
            $merged[] = $device;
            $usedIncoming[$key] = true;
        }

        return [
            'devices' => $merged,
            'preserved_keys' => array_values(array_unique($preservedKeys)),
        ];
    }

  /**
     * @param  array<int, array<string, string>>  $existingRows
     * @param  array<int, array<string, string>>  $incomingRows
     * @param  array<string, string>  $baselines
     * @param  list<string>  $deletedKeys
     * @return array{rows: array<int, array<string, string>>, preserved_keys: list<string>}
     */
    private function mergeSimpleSummaryRows(
        array $existingRows,
        array $incomingRows,
        array $baselines,
        array $deletedKeys = [],
    ): array {
        $incomingNormalized = $this->normalizeSimpleSummaryRows($incomingRows);
        if ($incomingNormalized === []) {
            return ['rows' => [], 'preserved_keys' => []];
        }

        $preservedKeys = [];
        $deletedKeySet = array_fill_keys($deletedKeys, true);
        $existingNormalized = $this->normalizeSimpleSummaryRows($existingRows);

        $incomingByKey = [];
        foreach ($incomingNormalized as $row) {
            $key = $this->simpleSummaryRowKey($row);
            if ($key === '|') {
                continue;
            }
            $incomingByKey[$key] = $row;
        }

        $merged = [];
        $usedIncoming = [];

        foreach ($existingNormalized as $row) {
            $key = $this->simpleSummaryRowKey($row);
            if ($key !== '|' && isset($incomingByKey[$key])) {
                $incoming = $incomingByKey[$key];
                $baseline = trim((string) ($baselines[$key] ?? ''));
                $incomingFingerprint = $this->simpleSummaryRowFingerprint($incoming);
                $serverFingerprint = $this->simpleSummaryRowFingerprint($row);
                if ($baseline !== '' && $incomingFingerprint === $baseline && $serverFingerprint !== $baseline) {
                    $merged[] = $row;
                    $preservedKeys[] = $key;
                } else {
                    $merged[] = $incoming;
                }
                $usedIncoming[$key] = true;
            } else {
                if ($key !== '|' && isset($deletedKeySet[$key])) {
                    continue;
                }
                $baseline = trim((string) ($baselines[$key] ?? ''));
                $serverFingerprint = $this->simpleSummaryRowFingerprint($row);
                if ($baseline === '') {
                    $merged[] = $row;
                    if ($key !== '|') {
                        $preservedKeys[] = $key;
                    }
                } elseif ($serverFingerprint !== $baseline) {
                    $merged[] = $row;
                    if ($key !== '|') {
                        $preservedKeys[] = $key;
                    }
                }
            }
        }

        foreach ($incomingNormalized as $row) {
            $key = $this->simpleSummaryRowKey($row);
            if ($key === '|' || ! empty($usedIncoming[$key])) {
                continue;
            }
            $merged[] = $row;
            $usedIncoming[$key] = true;
        }

        return [
            'rows' => $merged,
            'preserved_keys' => array_values(array_unique($preservedKeys)),
        ];
    }

    /**
     * @param  array<string, mixed>  $summary
     */
    private function summaryRowContentFingerprint(array $summary, array $summaryFields): string
    {
        $payload = [];
        foreach ($summaryFields as $field) {
            $payload[$field] = trim((string) ($summary[$field] ?? ''));
        }
        $payload['data_wipe_enabled'] = (bool) ($summary['data_wipe_enabled'] ?? false);
        $payload['data_wipe_calendar'] = (string) ($this->normalizeWipeCalendarDate($summary['data_wipe_calendar'] ?? null) ?? '');
        ksort($payload);

        return json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    /**
     * @param  array<string, string>  $row
     */
    private function simpleSummaryRowKey(array $row): string
    {
        return strtolower(trim((string) ($row['device_type'] ?? ''))).'|'.strtolower(trim((string) ($row['order_number'] ?? '')));
    }

    /**
     * @param  array<string, string>  $row
     */
    private function simpleSummaryRowFingerprint(array $row): string
    {
        return json_encode([
            'order_number' => trim((string) ($row['order_number'] ?? '')),
            'device_type' => trim((string) ($row['device_type'] ?? '')),
            'count' => trim((string) ($row['count'] ?? '')),
            'weight_lbs' => trim((string) ($row['weight_lbs'] ?? '')),
        ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

}
