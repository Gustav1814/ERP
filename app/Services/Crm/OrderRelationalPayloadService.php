<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use App\Support\MarketplaceReturnProcessing;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class OrderRelationalPayloadService
{
    public static function hydrateOrder(ErpOrder $order): ErpOrder
    {
        if (! self::available()) {
            return $order;
        }

        $order->setAttribute('crm_payload_json', self::payloadForOrder($order));
        $order->setAttribute('pickup_photos_json', self::orderMedia($order, 'pickup_photo'));
        $order->setAttribute('lead_images_json', self::orderMedia($order, 'lead_image'));
        $order->setAttribute('attachments_json', self::orderMedia($order, 'attachment'));

        $currentStatuses = self::currentStatuses($order);
        if ($currentStatuses !== []) {
            $order->setAttribute('current_statuses', $currentStatuses);
            $order->setAttribute('statuses', array_values(array_filter(array_unique($currentStatuses))));
        }

        return $order;
    }

    /**
     * @template TKey of array-key
     * @param  Collection<TKey, ErpOrder>  $orders
     * @return Collection<TKey, ErpOrder>
     */
    public static function hydrateOrders(Collection $orders): Collection
    {
        if (! self::available() || $orders->isEmpty()) {
            return $orders;
        }

        foreach ($orders as $order) {
            self::hydrateOrder($order);
        }

        return $orders;
    }

    public static function payloadForOrder(ErpOrder $order): array
    {
        $payload = self::payloadFromFlatRow($order) ?? [];
        $payload['manual'] = self::manualPayload($order);
        $payload['inventory_detail'] = self::inventoryDetailPayload($order);

        $statusActivity = self::statusActivity($order);
        if ($statusActivity !== []) {
            $payload['current_status_activity'] = $statusActivity;
        }

        return $payload;
    }

    private static ?bool $availableCache = null;
    private static array $columnCache = [];

    private static function hasSummaryColumn(string $column): bool
    {
        if (! isset(self::$columnCache[$column])) {
            self::$columnCache[$column] = Schema::hasColumn('erp_order_inventory_summary_rows', $column);
        }

        return self::$columnCache[$column];
    }

    private static function available(): bool
    {
        if (self::$availableCache === null) {
            self::$availableCache = Schema::hasTable('erp_order_inventory_details')
                && Schema::hasTable('erp_order_flat_payloads');
        }

        return self::$availableCache;
    }

    private static function payloadFromFlatRow(ErpOrder $order): ?array
    {
        if (! self::available()) {
            return null;
        }

        $row = DB::table('erp_order_flat_payloads')->where('erp_order_id', $order->id)->first();
        if (! $row) {
            return null;
        }

        return [
            'source' => [
                'system' => $row->source_system,
                'lead_id' => $row->source_lead_id,
                'order_id' => $row->source_order_id,
            ],
            'order' => [
                'title' => $row->order_title,
                'status' => $row->order_status,
                'message' => $row->order_message,
                'quantity' => $row->order_quantity,
                'attachments' => self::orderMedia($order, 'attachment'),
                'pickup_cost' => $row->order_pickup_cost,
                'estimate_value' => $row->order_estimate_value,
                'qualify_status' => $row->order_qualify_status,
                'type_of_equipment' => $row->order_type_of_equipment,
                'pickup_cost_status' => $row->order_pickup_cost_status,
                'data_destruction_type' => $row->order_data_destruction_type,
            ],
            'company' => [
                'name' => $row->company_name,
                'lead_channel' => $row->company_lead_channel,
                'customer_type' => $row->company_customer_type,
                'hear_about_us' => $row->company_hear_about_us,
                'primary_email' => $row->company_primary_email,
                'primary_phone' => $row->company_primary_phone,
                'primary_contact_name' => $row->company_primary_contact_name,
            ],
            'schedule' => [
                'start_date' => $row->schedule_start_date,
                'pickup_date' => $row->schedule_pickup_date,
            ],
            'addresses' => [
                'pickup' => [
                    'line1' => $row->pickup_address_line1,
                    'line2' => $row->pickup_address_line2,
                    'city' => $row->pickup_address_city,
                    'state' => $row->pickup_address_state,
                    'zip' => $row->pickup_address_zip,
                    'country' => $row->pickup_address_country,
                ],
                'billing' => [
                    'line1' => $row->billing_address_line1,
                    'line2' => $row->billing_address_line2,
                    'city' => $row->billing_address_city,
                    'state' => $row->billing_address_state,
                    'zip' => $row->billing_address_zip,
                    'country' => $row->billing_address_country,
                ],
            ],
            'company_binding' => [
                'mode' => $row->company_binding_mode,
            ],
        ];
    }

    private static function manualPayload(ErpOrder $order): array
    {
        $detail = DB::table('erp_order_manual_details')->where('erp_order_id', $order->id)->first();
        $flat = null;
        $services = DB::table('erp_order_manual_services')
            ->where('erp_order_id', $order->id)
            ->orderBy('position')
            ->get(['service_type', 'service_name'])
            ->groupBy('service_type');

        $payload = [
            'summary' => $detail?->summary ?? '',
            'notes' => $detail?->notes ?? '',
            'services' => $services->get('service', collect())->pluck('service_name')->values()->all(),
            'serialization_services' => $services->get('serialization_service', collect())->pluck('service_name')->values()->all(),
        ];

        if (self::available()) {
            $flat = DB::table('erp_order_flat_payloads')->where('erp_order_id', $order->id)->first();
            if ($flat) {
                $payload['summary'] = $flat->manual_summary ?? $payload['summary'];
                $payload['notes'] = $flat->manual_notes ?? $payload['notes'];
                $payload['services'] = self::linesFromText($flat->manual_services_text) ?: $payload['services'];
                $payload['serialization_services'] = self::linesFromText($flat->manual_serialization_services_text) ?: $payload['serialization_services'];
                if ($flat->manual_services_selection_updated_at) {
                    $payload['services_selection_updated_at'] = $flat->manual_services_selection_updated_at;
                    $payload['services_selection_updated_by'] = self::auditRecord(
                        $flat->manual_services_selection_updated_by_id,
                        $flat->manual_services_selection_updated_by_name,
                        $flat->manual_services_selection_updated_by_email,
                    );
                }
            }
        }

        $lockedAt = trim((string) ($detail?->services_selection_locked_at ?? ''));
        if ($lockedAt === '') {
            $lockedAt = trim((string) ($flat?->manual_services_selection_locked_at ?? ''));
        }
        $lockedBy = self::auditRecord(
            $detail?->services_selection_locked_by_id ?? $flat?->manual_services_selection_locked_by_id ?? null,
            $detail?->services_selection_locked_by_name ?? $flat?->manual_services_selection_locked_by_name ?? null,
            $detail?->services_selection_locked_by_email ?? $flat?->manual_services_selection_locked_by_email ?? null,
        );

        if ($lockedAt !== '' || (bool) ($detail?->services_selection_locked ?? false) || (bool) ($flat?->manual_services_selection_locked ?? false)) {
            $payload['services_selection_locked'] = true;
            $payload['services_selection_locked_at'] = $lockedAt;
            $payload['services_selection_locked_by'] = $lockedBy;
            $payload['services_selection_lock'] = [
                'locked_at' => $lockedAt,
                'locked_by' => $lockedBy,
            ];
        }

        return $payload;
    }

    private static function inventoryDetailPayload(ErpOrder $order): array
    {
        $detail = DB::table('erp_order_inventory_details')->where('erp_order_id', $order->id)->first();
        $inventory = [
            'pickup_by' => $detail?->pickup_by ?? '',
            'tracking_number' => $detail?->tracking_number,
            'account_manager' => $detail?->account_manager ?? '',
            'delivered_date' => $detail?->delivered_date,
            'delivery_date' => $detail?->delivery_date,
            'bol' => $detail?->bol ?? '',
            'certificates' => self::certificates($order),
            'devices' => self::summaryDevices($order),
            'simple_summary' => self::simpleSummaryRows($order),
            'summary_layout' => $detail?->summary_layout ?? '',
            'rough_summary' => self::roughSummary($order, $detail),
            'summary_table_lock' => self::summaryTableLock($detail),
            'summary_table_updated_at' => $detail?->summary_table_updated_at,
        ];

        if ($inventory['devices'] !== []) {
            $inventory['summary'] = (array) ($inventory['devices'][0]['summary'] ?? []);
        } else {
            $legacy = self::legacySummary($order);
            if ($legacy !== []) {
                $inventory['summary'] = $legacy;
            }
        }

        return $inventory;
    }

    private static function summaryDevices(ErpOrder $order): array
    {
        return DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $order->id)
            ->where('source_kind', 'summary_table')
            ->orderBy('row_index')
            ->get()
            ->filter(fn ($row) => ! MarketplaceReturnProcessing::isReturnProcessingOrderId((string) ($row->order_id ?? '')))
            ->map(fn ($row) => [
                'inventory_type' => $row->inventory_type,
                'inventory_number' => $row->inventory_number,
                'summary' => self::summaryRowPayload($row),
            ])
            ->values()
            ->all();
    }

    private static function legacySummary(ErpOrder $order): array
    {
        $row = DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $order->id)
            ->where('source_kind', 'legacy_summary')
            ->orderBy('row_index')
            ->first();

        return $row && ! MarketplaceReturnProcessing::isReturnProcessingOrderId((string) ($row->order_id ?? ''))
            ? self::summaryRowPayload($row)
            : [];
    }

    private static function summaryRowPayload(object $row): array
    {
        $payload = [
            'order_id' => $row->order_id ?? '',
            'location' => $row->location ?? '',
            'part_number' => $row->part_number ?? '',
            'device_type' => $row->device_type ?? '',
            'data_classification' => $row->data_classification ?? 'non_data_bearing',
            'serial_number' => $row->serial_number ?? '',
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
            ...(self::hasSummaryColumn('erasure_method_1')
                ? ['erasure_method_1' => $row->erasure_method_1 ?? '']
                : []),
            ...(self::hasSummaryColumn('erasure_result_1')
                ? ['erasure_result_1' => $row->erasure_result_1 ?? '']
                : []),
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
            ...(self::hasSummaryColumn('marketplace_unlist_reason')
                ? ['marketplace_unlist_reason' => $row->marketplace_unlist_reason ?? '']
                : []),
            ...(self::hasSummaryColumn('marketplace_unlisted_at')
                ? ['marketplace_unlisted_at' => $row->marketplace_unlisted_at ?? '']
                : []),
            ...(self::hasSummaryColumn('pulled')
                ? ['pulled' => (int) ($row->pulled ?? 0)]
                : []),
            ...(self::hasSummaryColumn('lost')
                ? ['lost' => (int) ($row->lost ?? 0)]
                : []),
            ...(self::hasSummaryColumn('returned')
                ? [
                    'returned' => (int) ($row->returned ?? 0),
                    'returned_date' => $row->returned_date ?? '',
                ]
                : []),
            ...(self::hasSummaryColumn('return_count')
                ? ['return_count' => (int) ($row->return_count ?? 0)]
                : []),
            'marketplace_adjustments' => self::marketplaceAdjustments((int) $row->id),
            'pictures' => self::summaryRowMedia((int) $row->id),
        ];

        return array_filter($payload, fn ($value) => $value !== null);
    }

    private static function marketplaceAdjustments(int $summaryRowId): array
    {
        return DB::table('erp_order_summary_row_marketplace_adjustments')
            ->where('summary_row_id', $summaryRowId)
            ->orderBy('position')
            ->get()
            ->map(fn ($row) => [
                'id' => $row->adjustment_id,
                'label' => $row->label,
                'value' => $row->value,
                'enabled' => (bool) $row->enabled,
                'custom' => (bool) $row->custom,
            ])
            ->values()
            ->all();
    }

    private static function summaryRowMedia(int $summaryRowId): array
    {
        return DB::table('erp_order_summary_row_media')
            ->where('summary_row_id', $summaryRowId)
            ->where('media_type', 'picture')
            ->orderBy('position')
            ->get()
            ->map(fn ($row) => self::mediaRow($row))
            ->values()
            ->all();
    }

    private static function simpleSummaryRows(ErpOrder $order): array
    {
        return DB::table('erp_order_simple_summary_rows')
            ->where('erp_order_id', $order->id)
            ->orderBy('row_index')
            ->get()
            ->map(fn ($row) => [
                'order_number' => $row->order_number,
                'device_type' => $row->device_type,
                'count' => $row->count,
                'weight_lbs' => $row->weight_lbs,
            ])
            ->values()
            ->all();
    }

    private static function roughSummary(ErpOrder $order, ?object $detail): array
    {
        $lines = DB::table('erp_order_rough_summary_lines')
            ->where('erp_order_id', $order->id)
            ->orderBy('line_index')
            ->get()
            ->map(fn ($row) => [
                'device_type' => $row->device_type,
                'count' => $row->count,
                'weight_lbs' => $row->weight_lbs,
                'weight_mode' => $row->weight_mode,
            ])
            ->values()
            ->all();
        $weightMode = trim((string) ($detail?->rough_summary_weight_mode ?? ''));
        if ($weightMode === '' && $lines !== []) {
            $weightMode = trim((string) ($lines[0]['weight_mode'] ?? ''));
        }

        $summary = [
            'weight_mode' => $weightMode !== '' ? $weightMode : 'settings',
            'lines' => $lines,
        ];

        if ($detail?->rough_summary_locked_at) {
            $summary['locked_at'] = $detail->rough_summary_locked_at;
            $summary['locked_by'] = self::auditRecord(
                $detail->rough_summary_locked_by_id,
                $detail->rough_summary_locked_by_name,
                $detail->rough_summary_locked_by_email,
            );
        }

        return $summary;
    }

    private static function summaryTableLock(?object $detail): array
    {
        if (! $detail?->summary_table_locked_at) {
            return [];
        }

        return [
            'locked_at' => $detail->summary_table_locked_at,
            'locked_by' => self::auditRecord(
                $detail->summary_table_locked_by_id,
                $detail->summary_table_locked_by_name,
                $detail->summary_table_locked_by_email,
            ),
        ];
    }

    private static function certificates(ErpOrder $order): array
    {
        return DB::table('erp_order_certificates')
            ->where('erp_order_id', $order->id)
            ->orderBy('position')
            ->get()
            ->map(fn ($row) => self::mediaRow($row))
            ->values()
            ->all();
    }

    private static function orderMedia(ErpOrder $order, string $type): array
    {
        return DB::table('erp_order_media')
            ->where('erp_order_id', $order->id)
            ->where('media_type', $type)
            ->orderBy('position')
            ->get()
            ->map(fn ($row) => self::mediaRow($row))
            ->values()
            ->all();
    }

    private static function statusActivity(ErpOrder $order): array
    {
        return DB::table('erp_order_status_tracks')
            ->where('erp_order_id', $order->id)
            ->orderBy('track')
            ->get()
            ->mapWithKeys(fn ($row) => [
                (string) $row->track => [
                    'status' => $row->status,
                    'updated_at' => $row->updated_at_from_payload,
                    'updated_by' => self::auditRecord($row->updated_by_id, $row->updated_by_name, $row->updated_by_email),
                ],
            ])
            ->all();
    }

    private static function currentStatuses(ErpOrder $order): array
    {
        return DB::table('erp_order_status_tracks')
            ->where('erp_order_id', $order->id)
            ->orderBy('track')
            ->pluck('status', 'track')
            ->filter(fn ($status) => $status !== null && $status !== '')
            ->all();
    }

    private static function mediaRow(object $row): array
    {
        return [
            'name' => $row->name,
            'path' => $row->path,
            'url' => $row->url,
        ];
    }

    private static function auditRecord(mixed $id, mixed $name, mixed $email): array
    {
        return [
            'id' => is_numeric($id) ? (int) $id : null,
            'name' => $name,
            'email' => $email,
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
