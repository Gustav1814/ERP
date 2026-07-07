<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use App\Models\Crm\InventoryType;
use App\Support\MarketplaceReturnProcessing;
use App\Support\SummaryTestResultFields;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class OrderRelationalSyncService
{
    /**
     * Copy the current JSON-backed order state into normalized relational tables.
     *
     * This is intentionally replace-for-order so the command can be re-run during
     * the transition without creating duplicate child rows.
     */
    public static function syncFromOrder(ErpOrder $order): void
    {
        if (! Schema::hasTable('erp_order_inventory_details')) {
            return;
        }

        $payload = (array) (self::rawJsonAttribute($order, 'crm_payload_json') ?? ($order->crm_payload_json ?? []));
        $pickupPhotos = (array) self::mediaAttribute($order, 'pickup_photos_json');
        $leadImages = (array) self::mediaAttribute($order, 'lead_images_json');
        $attachments = (array) self::mediaAttribute($order, 'attachments_json');
        $manual = (array) ($payload['manual'] ?? []);
        $inventory = (array) ($payload['inventory_detail'] ?? []);
        $currentStatuses = self::currentStatusesForSync($order, $payload);
        $classificationByType = self::classificationByType();
        $now = now();

        DB::transaction(function () use ($order, $payload, $manual, $inventory, $currentStatuses, $classificationByType, $pickupPhotos, $leadImages, $attachments, $now): void {
            $preservedSummaryRowFields = self::capturePreservedSummaryRowFields((int) $order->id);
            $returnProcessingRows = self::captureReturnProcessingRows((int) $order->id);

            self::deleteForOrder($order);

            self::insertFlatPayload($order, $payload, $manual, $now);

            $manualLockRecord = (array) ($manual['services_selection_lock'] ?? []);
            $manualLockedAt = self::timestamp($manualLockRecord['locked_at'] ?? $manual['services_selection_locked_at'] ?? null);
            $manualLock = self::auditRecord((array) ($manualLockRecord['locked_by'] ?? $manual['services_selection_locked_by'] ?? []));
            DB::table('erp_order_manual_details')->insert([
                'erp_order_id' => $order->id,
                'summary' => self::nullableString($manual['summary'] ?? null),
                'notes' => self::nullableString($manual['notes'] ?? null),
                'services_selection_locked' => $manualLockedAt !== null || self::bool($manual['services_selection_locked'] ?? false),
                'services_selection_locked_at' => $manualLockedAt,
                'services_selection_locked_by_id' => $manualLock['id'],
                'services_selection_locked_by_name' => $manualLock['name'],
                'services_selection_locked_by_email' => $manualLock['email'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            self::insertManualServices($order, 'service', (array) ($manual['services'] ?? []), $now);
            self::insertManualServices($order, 'serialization_service', (array) ($manual['serialization_services'] ?? []), $now);

            $summaryLock = self::auditRecord((array) data_get($inventory, 'summary_table_lock.locked_by', []));
            $roughLock = self::auditRecord((array) data_get($inventory, 'rough_summary.locked_by', []));
            DB::table('erp_order_inventory_details')->insert([
                'erp_order_id' => $order->id,
                'pickup_by' => self::nullableString($inventory['pickup_by'] ?? null),
                'tracking_number' => self::nullableString($inventory['tracking_number'] ?? null),
                'account_manager' => self::nullableString($inventory['account_manager'] ?? null),
                'delivered_date' => self::date($inventory['delivered_date'] ?? null),
                'delivery_date' => self::date($inventory['delivery_date'] ?? null),
                'bol' => self::nullableString($inventory['bol'] ?? null),
                'summary_layout' => self::nullableString($inventory['summary_layout'] ?? null),
                'summary_table_updated_at' => self::timestamp($inventory['summary_table_updated_at'] ?? null),
                'summary_table_locked_at' => self::timestamp(data_get($inventory, 'summary_table_lock.locked_at')),
                'summary_table_locked_by_id' => $summaryLock['id'],
                'summary_table_locked_by_name' => $summaryLock['name'],
                'summary_table_locked_by_email' => $summaryLock['email'],
                'rough_summary_weight_mode' => self::nullableString(data_get($inventory, 'rough_summary.weight_mode')),
                'rough_summary_locked_at' => self::timestamp(data_get($inventory, 'rough_summary.locked_at')),
                'rough_summary_locked_by_id' => $roughLock['id'],
                'rough_summary_locked_by_name' => $roughLock['name'],
                'rough_summary_locked_by_email' => $roughLock['email'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            self::insertSummaryRows($order, $inventory, $classificationByType, $now, $preservedSummaryRowFields);
            self::reinsertReturnProcessingRows($order, $returnProcessingRows, $now);
            self::insertSimpleSummaryRows($order, (array) ($inventory['simple_summary'] ?? []), $classificationByType, $now);
            self::insertRoughSummaryLines($order, (array) data_get($inventory, 'rough_summary.lines', []), $classificationByType, $now);
            self::insertCertificates($order, (array) ($inventory['certificates'] ?? []), $now);
            self::insertOrderMedia($order, 'pickup_photo', $pickupPhotos, $now);
            self::insertOrderMedia($order, 'lead_image', $leadImages, $now);
            self::insertOrderMedia($order, 'attachment', $attachments, $now);
            self::insertStatusTracks($order, $payload, $currentStatuses, $now);
        });
    }

    public static function deleteForOrder(ErpOrder $order): void
    {
        if (! Schema::hasTable('erp_order_inventory_details')) {
            return;
        }

        foreach ([
            'erp_order_status_tracks',
            'erp_order_media',
            'erp_order_certificates',
            'erp_order_rough_summary_lines',
            'erp_order_simple_summary_rows',
            'erp_order_inventory_summary_rows',
            'erp_order_inventory_details',
            'erp_order_manual_services',
            'erp_order_manual_details',
            'erp_order_flat_payloads',
        ] as $table) {
            if (Schema::hasTable($table)) {
                DB::table($table)->where('erp_order_id', $order->id)->delete();
            }
        }
    }

    /**
     * Return-processing rows (HB123-1-R1) live only in marketplace workflow, not serialization.
     *
     * @return list<array<string, mixed>>
     */
    private static function captureReturnProcessingRows(int $erpOrderId): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        return DB::table('erp_order_inventory_summary_rows')
            ->where('erp_order_id', $erpOrderId)
            ->whereIn('source_kind', ['summary_table', 'legacy_summary'])
            ->orderBy('row_index')
            ->get()
            ->filter(fn ($row) => MarketplaceReturnProcessing::isReturnProcessingOrderId((string) ($row->order_id ?? '')))
            ->map(fn ($row) => (array) $row)
            ->values()
            ->all();
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     */
    private static function reinsertReturnProcessingRows(ErpOrder $order, array $rows, Carbon $now): void
    {
        if ($rows === [] || ! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return;
        }

        foreach ($rows as $row) {
            unset($row['id'], $row['serial_number_norm']);
            $row['erp_order_id'] = $order->id;
            $row['updated_at'] = $now;
            if (! array_key_exists('created_at', $row) || $row['created_at'] === null) {
                $row['created_at'] = $now;
            }
            DB::table('erp_order_inventory_summary_rows')->insert($row);
        }
    }

    /**
     * Row-level flags updated outside the serialization editor (e.g. returns / pulled) must
     * survive the replace-for-order sync when another user saves the summary table.
     *
     * @return array<string, array<string, mixed>>
     */
    private static function capturePreservedSummaryRowFields(int $erpOrderId): array
    {
        if (! Schema::hasTable('erp_order_inventory_summary_rows')) {
            return [];
        }

        $columns = ['id', 'order_id', 'created_at'];
        $hasPulled = Schema::hasColumn('erp_order_inventory_summary_rows', 'pulled');
        $hasLost = Schema::hasColumn('erp_order_inventory_summary_rows', 'lost');
        $hasReturned = Schema::hasColumn('erp_order_inventory_summary_rows', 'returned');
        $hasReturnCount = Schema::hasColumn('erp_order_inventory_summary_rows', 'return_count');
        if ($hasPulled) {
            $columns[] = 'pulled';
        }
        if ($hasLost) {
            $columns[] = 'lost';
        }
        if ($hasReturned) {
            $columns[] = 'returned';
            $columns[] = 'returned_date';
        }
        if ($hasReturnCount) {
            $columns[] = 'return_count';
        }
        foreach (['returns_next_step', 'returns_notes'] as $returnsColumn) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', $returnsColumn)) {
                $columns[] = $returnsColumn;
            }
        }

        $marketplaceColumns = [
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
        ];
        foreach ($marketplaceColumns as $column) {
            if (Schema::hasColumn('erp_order_inventory_summary_rows', $column)) {
                $columns[] = $column;
            }
        }

        $out = [];
        foreach (DB::table('erp_order_inventory_summary_rows')->where('erp_order_id', $erpOrderId)->get($columns) as $row) {
            $key = strtolower(trim((string) ($row->order_id ?? '')));
            if ($key === '') {
                continue;
            }
            $preserved = [];
            if ($hasPulled) {
                $preserved['pulled'] = self::bool($row->pulled ?? false);
            }
            if ($hasLost) {
                $preserved['lost'] = self::bool($row->lost ?? false);
            }
            if ($hasReturned) {
                $preserved['returned'] = self::bool($row->returned ?? false);
                $preserved['returned_date'] = self::nullableString($row->returned_date ?? null);
            }
            if ($hasReturnCount) {
                $preserved['return_count'] = (int) ($row->return_count ?? 0);
            }
            foreach (['returns_next_step', 'returns_notes'] as $returnsColumn) {
                if (! in_array($returnsColumn, $columns, true)) {
                    continue;
                }
                $value = self::nullableString($row->{$returnsColumn} ?? null);
                if ($value !== null) {
                    $preserved[$returnsColumn] = $value;
                }
            }
            $createdAt = self::nullableString($row->created_at ?? null);
            if ($createdAt !== null) {
                $preserved['created_at'] = $createdAt;
            }
            foreach ($marketplaceColumns as $column) {
                if (! in_array($column, $columns, true)) {
                    continue;
                }
                $value = $row->{$column} ?? null;
                if ($value === null || (is_string($value) && trim($value) === '')) {
                    continue;
                }
                $preserved[$column] = is_string($value) ? $value : (string) $value;
            }
            if (Schema::hasTable('erp_order_summary_row_marketplace_adjustments')) {
                $adjustments = DB::table('erp_order_summary_row_marketplace_adjustments')
                    ->where('summary_row_id', (int) $row->id)
                    ->orderBy('position')
                    ->get(['adjustment_id', 'label', 'value', 'enabled', 'custom', 'position']);
                if ($adjustments->isNotEmpty()) {
                    $preserved['marketplace_adjustments'] = $adjustments->map(static fn ($adjustment) => [
                        'id' => $adjustment->adjustment_id,
                        'label' => $adjustment->label,
                        'value' => $adjustment->value,
                        'enabled' => (bool) $adjustment->enabled,
                        'custom' => (bool) $adjustment->custom,
                    ])->all();
                }
            }
            $out[$key] = $preserved;
        }

        return $out;
    }

    public static function backfillAll(?array $orderIds = null): int
    {
        $synced = 0;
        ErpOrder::withTrashed()
            ->when($orderIds !== null && $orderIds !== [], fn ($query) => $query->whereIn('id', $orderIds))
            ->orderBy('id')
            ->chunkById(100, function ($orders) use (&$synced): void {
                foreach ($orders as $order) {
                    self::syncFromOrder($order);
                    $synced++;
                }
            });

        return $synced;
    }

    /**
     * @return array<string, int>
     */
    public static function counts(): array
    {
        $tables = [
            'erp_order_manual_details',
            'erp_order_flat_payloads',
            'erp_order_manual_services',
            'erp_order_inventory_details',
            'erp_order_inventory_summary_rows',
            'erp_order_summary_row_marketplace_adjustments',
            'erp_order_summary_row_media',
            'erp_order_simple_summary_rows',
            'erp_order_rough_summary_lines',
            'erp_order_certificates',
            'erp_order_media',
            'erp_order_status_tracks',
        ];

        $counts = [];
        foreach ($tables as $table) {
            $counts[$table] = Schema::hasTable($table) ? DB::table($table)->count() : 0;
        }

        return $counts;
    }

    private static function insertManualServices(ErpOrder $order, string $type, array $services, Carbon $now): void
    {
        $seen = [];
        foreach (array_values($services) as $position => $service) {
            $name = self::nullableString($service);
            if ($name === null) {
                continue;
            }
            $key = mb_strtolower($name);
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            DB::table('erp_order_manual_services')->insert([
                'erp_order_id' => $order->id,
                'service_type' => $type,
                'service_name' => $name,
                'position' => $position,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertFlatPayload(ErpOrder $order, array $payload, array $manual, Carbon $now): void
    {
        if (! Schema::hasTable('erp_order_flat_payloads')) {
            return;
        }

        $source = (array) ($payload['source'] ?? []);
        $orderPayload = (array) ($payload['order'] ?? []);
        $company = (array) ($payload['company'] ?? []);
        $schedule = (array) ($payload['schedule'] ?? []);
        $binding = (array) ($payload['company_binding'] ?? []);
        $addresses = (array) ($payload['addresses'] ?? []);
        $pickup = (array) ($addresses['pickup'] ?? []);
        $billing = (array) ($addresses['billing'] ?? []);
        $updatedBy = self::auditRecord((array) ($manual['services_selection_updated_by'] ?? []));
        $manualLockRecord = (array) ($manual['services_selection_lock'] ?? []);
        $lockedAt = self::timestamp($manualLockRecord['locked_at'] ?? $manual['services_selection_locked_at'] ?? null);
        $lockedBy = self::auditRecord((array) ($manualLockRecord['locked_by'] ?? $manual['services_selection_locked_by'] ?? []));

        DB::table('erp_order_flat_payloads')->insert([
            'erp_order_id' => $order->id,
            'source_system' => self::nullableString($source['system'] ?? $order->source_system ?? null),
            'source_lead_id' => self::intValue($source['lead_id'] ?? $order->source_lead_id ?? null),
            'source_order_id' => self::nullableString($source['order_id'] ?? $order->source_order_id ?? null),
            'order_title' => self::nullableString($orderPayload['title'] ?? $order->title ?? null),
            'order_status' => self::nullableString($orderPayload['status'] ?? $order->status ?? null),
            'order_message' => self::nullableString($orderPayload['message'] ?? $order->message ?? null),
            'order_quantity' => self::nullableString($orderPayload['quantity'] ?? $order->quantity ?? null),
            'order_estimate_value' => self::decimalValue($orderPayload['estimate_value'] ?? $order->estimate_value ?? null),
            'order_pickup_cost' => self::decimalValue($orderPayload['pickup_cost'] ?? $order->pickup_cost ?? null),
            'order_pickup_cost_status' => self::nullableString($orderPayload['pickup_cost_status'] ?? $order->pickup_cost_status ?? null),
            'order_qualify_status' => self::nullableString($orderPayload['qualify_status'] ?? $order->qualify_status ?? null),
            'order_type_of_equipment' => self::nullableString($orderPayload['type_of_equipment'] ?? $order->type_of_equipment ?? null),
            'order_data_destruction_type' => self::nullableString($orderPayload['data_destruction_type'] ?? $order->data_destruction_type ?? null),
            'company_name' => self::nullableString($company['name'] ?? $order->company?->name ?? null),
            'company_primary_contact_name' => self::nullableString($company['primary_contact_name'] ?? $order->company?->primary_contact_name ?? null),
            'company_primary_email' => self::nullableString($company['primary_email'] ?? $order->company?->primary_email ?? null),
            'company_primary_phone' => self::nullableString($company['primary_phone'] ?? $order->company?->primary_phone ?? null),
            'company_customer_type' => self::nullableString($company['customer_type'] ?? $order->company?->customer_type ?? null),
            'company_lead_channel' => self::nullableString($company['lead_channel'] ?? $order->company?->lead_channel ?? null),
            'company_hear_about_us' => self::nullableString($company['hear_about_us'] ?? $order->company?->hear_about_us ?? null),
            'schedule_start_date' => self::date($schedule['start_date'] ?? $order->start_date ?? null),
            'schedule_pickup_date' => self::date($schedule['pickup_date'] ?? $order->pickup_date ?? null),
            'company_binding_mode' => self::nullableString($binding['mode'] ?? null),
            'pickup_address_line1' => self::nullableString($pickup['line1'] ?? null),
            'pickup_address_line2' => self::nullableString($pickup['line2'] ?? null),
            'pickup_address_city' => self::nullableString($pickup['city'] ?? null),
            'pickup_address_state' => self::nullableString($pickup['state'] ?? null),
            'pickup_address_zip' => self::nullableString($pickup['zip'] ?? null),
            'pickup_address_country' => self::nullableString($pickup['country'] ?? null),
            'billing_address_line1' => self::nullableString($billing['line1'] ?? null),
            'billing_address_line2' => self::nullableString($billing['line2'] ?? null),
            'billing_address_city' => self::nullableString($billing['city'] ?? null),
            'billing_address_state' => self::nullableString($billing['state'] ?? null),
            'billing_address_zip' => self::nullableString($billing['zip'] ?? null),
            'billing_address_country' => self::nullableString($billing['country'] ?? null),
            'manual_summary' => self::nullableString($manual['summary'] ?? null),
            'manual_notes' => self::nullableString($manual['notes'] ?? null),
            'manual_services_text' => self::linesText((array) ($manual['services'] ?? [])),
            'manual_serialization_services_text' => self::linesText((array) ($manual['serialization_services'] ?? [])),
            'manual_services_selection_updated_at' => self::timestamp($manual['services_selection_updated_at'] ?? null),
            'manual_services_selection_updated_by_id' => $updatedBy['id'],
            'manual_services_selection_updated_by_name' => $updatedBy['name'],
            'manual_services_selection_updated_by_email' => $updatedBy['email'],
            'manual_services_selection_locked' => $lockedAt !== null || self::bool($manual['services_selection_locked'] ?? false),
            'manual_services_selection_locked_at' => $lockedAt,
            'manual_services_selection_locked_by_id' => $lockedBy['id'],
            'manual_services_selection_locked_by_name' => $lockedBy['name'],
            'manual_services_selection_locked_by_email' => $lockedBy['email'],
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    private static function insertSummaryRows(
        ErpOrder $order,
        array $inventory,
        array $classificationByType,
        Carbon $now,
        array $preservedSummaryRowFields = [],
    ): void
    {
        $rows = [];
        $devices = (array) ($inventory['devices'] ?? []);
        foreach ($devices as $device) {
            if (! is_array($device)) {
                continue;
            }
            $summaries = $device['summaries'] ?? null;
            $summaryRows = is_array($summaries) && $summaries !== []
                ? array_values(array_filter($summaries, fn ($summary) => is_array($summary)))
                : [(array) ($device['summary'] ?? [])];

            foreach ($summaryRows as $summary) {
                $summary = (array) $summary;
                if (MarketplaceReturnProcessing::isReturnProcessingOrderId((string) ($summary['order_id'] ?? ''))) {
                    continue;
                }
                if (! self::hasSummarySignal((array) $device, $summary)) {
                    continue;
                }
                $rows[] = [
                    'device' => (array) $device,
                    'summary' => $summary,
                    'source_kind' => 'summary_table',
                ];
            }
        }

        if ($rows === []) {
            $legacySummary = (array) ($inventory['summary'] ?? []);
            if (self::hasSummarySignal([], $legacySummary)) {
                $rows[] = [
                    'device' => [],
                    'summary' => $legacySummary,
                    'source_kind' => 'legacy_summary',
                ];
            }
        }

        foreach ($rows as $position => $row) {
            $device = $row['device'];
            $summary = $row['summary'];
            $deviceType = self::nullableString($summary['device_type'] ?? null)
                ?? self::nullableString($device['inventory_type'] ?? null);
            $classificationType = self::nullableString($device['inventory_type'] ?? null) ?? $deviceType;
            $orderKey = strtolower(trim((string) ($summary['order_id'] ?? '')));
            $preserved = $orderKey !== '' ? ($preservedSummaryRowFields[$orderKey] ?? null) : null;
            $summaryRowId = DB::table('erp_order_inventory_summary_rows')->insertGetId(array_merge([
                'erp_order_id' => $order->id,
                'company_id' => $order->company_id,
                'source_order_id' => self::nullableString($summary['order_id'] ?? null) ?? self::nullableString($order->source_order_id),
                'source_kind' => $row['source_kind'],
                'row_index' => $position,
                'inventory_type' => self::nullableString($device['inventory_type'] ?? null),
                'inventory_number' => self::nullableString($device['inventory_number'] ?? null),
                'data_classification' => self::dataClassificationForType($classificationType, $classificationByType),
                'order_id' => self::nullableString($summary['order_id'] ?? null),
                'location' => self::nullableString($summary['location'] ?? null),
                'part_number' => self::nullableString($summary['part_number'] ?? null),
                'device_type' => $deviceType,
                'serial_number' => self::nullableString($summary['serial_number'] ?? null),
                'model_type' => self::nullableString($summary['model_type'] ?? null),
                'processor' => self::nullableString($summary['processor'] ?? null),
                'gpu' => self::nullableString($summary['gpu'] ?? null),
                'ram' => self::nullableString($summary['ram'] ?? null),
                'storage' => self::nullableString($summary['storage'] ?? null),
                'os' => self::nullableString($summary['os'] ?? null),
                'battery_health' => self::nullableString($summary['battery_health'] ?? null),
                'display' => self::nullableString($summary['display'] ?? null),
                'touch' => self::nullableString($summary['touch'] ?? null),
                'cosmetic_condition_grade' => self::nullableString($summary['cosmetic_condition_grade'] ?? null),
                'notes' => self::nullableString($summary['notes'] ?? null),
                'data_wipe_enabled' => self::bool($summary['data_wipe_enabled'] ?? false),
                'data_wipe_calendar' => self::nullableString($summary['data_wipe_calendar'] ?? null),
                'erasure_method_1' => self::nullableString($summary['erasure_method_1'] ?? null),
                'erasure_result_1' => self::nullableString($summary['erasure_result_1'] ?? null),
                'hdd_model' => self::nullableString($summary['hdd_model'] ?? null),
                'hdd_serial_number' => self::nullableString($summary['hdd_serial_number'] ?? null),
                'secondary_hdd_model' => self::nullableString($summary['secondary_hdd_model'] ?? null),
                'secondary_hdd_serial_number' => self::nullableString($summary['secondary_hdd_serial_number'] ?? null),
                'cmos_test_result' => self::nullableString($summary['cmos_test_result'] ?? null),
                'speaker_test_result' => self::nullableString($summary['speaker_test_result'] ?? null),
                'lcd_test_result' => self::nullableString($summary['lcd_test_result'] ?? null),
                'keyboard_test_result' => self::nullableString($summary['keyboard_test_result'] ?? null),
                'touchpad_test_result' => self::nullableString($summary['touchpad_test_result'] ?? null),
                'wifi_test_result' => self::nullableString($summary['wifi_test_result'] ?? null),
                'battery_test_result' => self::nullableString($summary['battery_test_result'] ?? null),
                'webcam_test_result' => self::nullableString($summary['webcam_test_result'] ?? null),
                'next_step' => self::nullableString($summary['next_step'] ?? null),
                'pk_status' => self::nullableString($summary['pk_status'] ?? null),
                'pk_date' => self::date($summary['pk_date'] ?? null),
                'asin' => self::nullableString($summary['asin'] ?? null),
                'pk_team_notes' => self::nullableString($summary['pk_team_notes'] ?? null),
                'marketplace_pushed_at' => self::summaryTimestampOrPreserved($summary, $preserved, 'marketplace_pushed_at'),
                'marketplace_pushed_by' => self::summaryStringOrPreserved($summary, $preserved, 'marketplace_pushed_by'),
                'marketplace_processed_at' => self::summaryTimestampOrPreserved($summary, $preserved, 'marketplace_processed_at'),
                'marketplace_processed_by' => self::summaryStringOrPreserved($summary, $preserved, 'marketplace_processed_by'),
                'marketplace_shipment_id' => self::summaryStringOrPreserved($summary, $preserved, 'marketplace_shipment_id'),
                'marketplace_shipment_date' => self::summaryDateOrPreserved($summary, $preserved, 'marketplace_shipment_date'),
                'marketplace_listing_status' => self::summaryStringOrPreserved($summary, $preserved, 'marketplace_listing_status'),
                'marketplace_listed_type' => self::summaryStringOrPreserved($summary, $preserved, 'marketplace_listed_type'),
                'marketplace_listed_at' => self::summaryTimestampOrPreserved($summary, $preserved, 'marketplace_listed_at'),
                'created_at' => self::timestamp($preserved['created_at'] ?? null) ?? $now,
                'updated_at' => $now,
            ], array_merge(
                Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlist_reason')
                    ? [
                        'marketplace_unlist_reason' => self::summaryStringOrPreserved($summary, $preserved, 'marketplace_unlist_reason'),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'marketplace_unlisted_at')
                    ? [
                        'marketplace_unlisted_at' => self::summaryTimestampOrPreserved($summary, $preserved, 'marketplace_unlisted_at'),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'pulled')
                    ? [
                        'pulled' => array_key_exists('pulled', $summary)
                            ? self::bool($summary['pulled'])
                            : self::bool($preserved['pulled'] ?? false),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'lost')
                    ? [
                        'lost' => array_key_exists('lost', $summary)
                            ? self::bool($summary['lost'])
                            : self::bool($preserved['lost'] ?? false),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'returned')
                    ? [
                        'returned' => array_key_exists('returned', $summary)
                            ? self::bool($summary['returned'])
                            : self::bool($preserved['returned'] ?? false),
                        'returned_date' => array_key_exists('returned_date', $summary)
                            ? self::date($summary['returned_date'] ?? null)
                            : self::date($preserved['returned_date'] ?? null),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'return_count')
                    ? [
                        'return_count' => array_key_exists('return_count', $summary)
                            ? max(0, (int) ($summary['return_count'] ?? 0))
                            : max(0, (int) ($preserved['return_count'] ?? 0)),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_next_step')
                    ? [
                        'returns_next_step' => self::summaryStringOrPreserved($summary, $preserved, 'returns_next_step'),
                    ]
                    : [],
                Schema::hasColumn('erp_order_inventory_summary_rows', 'returns_notes')
                    ? [
                        'returns_notes' => self::summaryStringOrPreserved($summary, $preserved, 'returns_notes'),
                    ]
                    : [],
            )));

            self::insertMarketplaceAdjustments(
                $summaryRowId,
                self::summaryAdjustmentsOrPreserved($summary, $preserved),
                $now,
            );
            self::insertSummaryRowMedia($summaryRowId, (array) ($summary['pictures'] ?? []), $now);
        }
    }

    private static function insertMarketplaceAdjustments(int $summaryRowId, array $adjustments, Carbon $now): void
    {
        foreach (array_values($adjustments) as $position => $adjustment) {
            if (! is_array($adjustment)) {
                continue;
            }
            DB::table('erp_order_summary_row_marketplace_adjustments')->insert([
                'summary_row_id' => $summaryRowId,
                'adjustment_id' => self::nullableString($adjustment['id'] ?? null),
                'label' => self::nullableString($adjustment['label'] ?? null),
                'value' => self::nullableString($adjustment['value'] ?? null),
                'enabled' => self::bool($adjustment['enabled'] ?? false),
                'custom' => self::bool($adjustment['custom'] ?? false),
                'position' => $position,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertSummaryRowMedia(int $summaryRowId, array $items, Carbon $now): void
    {
        foreach (self::normalMediaRows($items) as $position => $row) {
            DB::table('erp_order_summary_row_media')->insert([
                'summary_row_id' => $summaryRowId,
                'media_type' => 'picture',
                'name' => $row['name'],
                'path' => $row['path'],
                'url' => $row['url'],
                'position' => $position,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertSimpleSummaryRows(ErpOrder $order, array $rows, array $classificationByType, Carbon $now): void
    {
        foreach (array_values($rows) as $position => $row) {
            if (! is_array($row)) {
                continue;
            }
            $deviceType = self::nullableString($row['device_type'] ?? null);
            if ($deviceType === null && self::nullableString($row['order_number'] ?? null) === null) {
                continue;
            }
            DB::table('erp_order_simple_summary_rows')->insert([
                'erp_order_id' => $order->id,
                'row_index' => $position,
                'order_number' => self::nullableString($row['order_number'] ?? null),
                'device_type' => $deviceType,
                'data_classification' => self::dataClassificationForType($deviceType, $classificationByType),
                'count' => self::nullableString($row['count'] ?? null),
                'weight_lbs' => self::nullableString($row['weight_lbs'] ?? null),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertRoughSummaryLines(ErpOrder $order, array $lines, array $classificationByType, Carbon $now): void
    {
        foreach (array_values($lines) as $position => $line) {
            if (! is_array($line)) {
                continue;
            }
            $deviceType = self::nullableString($line['device_type'] ?? null);
            if ($deviceType === null && self::nullableString($line['count'] ?? null) === null) {
                continue;
            }
            DB::table('erp_order_rough_summary_lines')->insert([
                'erp_order_id' => $order->id,
                'line_index' => $position,
                'device_type' => $deviceType,
                'data_classification' => self::dataClassificationForType($deviceType, $classificationByType),
                'count' => self::nullableString($line['count'] ?? null),
                'weight_lbs' => self::nullableString($line['weight_lbs'] ?? null),
                'weight_mode' => self::nullableString($line['weight_mode'] ?? null),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertCertificates(ErpOrder $order, array $items, Carbon $now): void
    {
        foreach (self::normalMediaRows($items) as $position => $row) {
            DB::table('erp_order_certificates')->insert([
                'erp_order_id' => $order->id,
                'position' => $position,
                'name' => $row['name'],
                'path' => $row['path'],
                'url' => $row['url'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertOrderMedia(ErpOrder $order, string $mediaType, array $items, Carbon $now): void
    {
        foreach (self::normalMediaRows($items) as $position => $row) {
            DB::table('erp_order_media')->insert([
                'erp_order_id' => $order->id,
                'media_type' => $mediaType,
                'position' => $position,
                'name' => $row['name'],
                'path' => $row['path'],
                'url' => $row['url'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function insertStatusTracks(ErpOrder $order, array $payload, array $currentStatuses, Carbon $now): void
    {
        $activity = (array) ($payload['current_status_activity'] ?? []);
        foreach ($currentStatuses as $track => $status) {
            $record = is_array($activity[$track] ?? null) ? (array) $activity[$track] : [];
            $updatedBy = self::auditRecord((array) ($record['updated_by'] ?? []));
            DB::table('erp_order_status_tracks')->insert([
                'erp_order_id' => $order->id,
                'track' => (string) $track,
                'status' => self::nullableString($status),
                'updated_at_from_payload' => self::timestamp($record['updated_at'] ?? null),
                'updated_by_id' => $updatedBy['id'],
                'updated_by_name' => $updatedBy['name'],
                'updated_by_email' => $updatedBy['email'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private static function currentStatusesForSync(ErpOrder $order, array $payload): array
    {
        $currentStatuses = (array) (self::rawJsonAttribute($order, 'current_statuses') ?? []);
        if ($currentStatuses === [] && is_array($order->current_statuses)) {
            $currentStatuses = (array) $order->current_statuses;
        }
        if ($currentStatuses !== []) {
            return $currentStatuses;
        }

        $fromActivity = [];
        foreach ((array) ($payload['current_status_activity'] ?? []) as $track => $activity) {
            if (! is_array($activity)) {
                continue;
            }
            $status = self::nullableString($activity['status'] ?? null);
            if ($status !== null) {
                $fromActivity[(string) $track] = $status;
            }
        }

        return $fromActivity;
    }

    private static function rawJsonAttribute(ErpOrder $order, string $key): mixed
    {
        if (! Schema::hasColumn('erp_orders', $key)) {
            return null;
        }

        $raw = $order->getRawOriginal($key);
        if ($raw === null || $raw === '') {
            return null;
        }
        if (is_array($raw)) {
            return $raw;
        }
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);

            return json_last_error() === JSON_ERROR_NONE ? $decoded : null;
        }

        return null;
    }

    /**
     * Read media from virtual attributes or normalized `erp_order_media` rows.
     *
     * @return array<int, mixed>
     */
    private static function mediaAttribute(ErpOrder $order, string $key): array
    {
        if ($order->hasVirtualRelationalAttribute($key)) {
            $virtual = $order->getAttribute($key);

            return is_array($virtual) ? $virtual : [];
        }

        $fromRaw = self::rawJsonAttribute($order, $key);
        if (is_array($fromRaw)) {
            return $fromRaw;
        }

        $fromAccessor = $order->getAttribute($key);

        return is_array($fromAccessor) ? $fromAccessor : [];
    }

    /**
     * @return array<int, array{name: ?string, path: ?string, url: ?string}>
     */
    private static function normalMediaRows(array $items): array
    {
        $rows = [];
        foreach (array_values($items) as $position => $item) {
            if (is_array($item)) {
                $name = self::nullableString($item['name'] ?? null);
                $path = self::nullableString($item['path'] ?? null);
                $url = self::nullableString($item['url'] ?? null);
            } else {
                $name = self::nullableString($item);
                $path = null;
                $url = null;
            }

            if ($name === null && $path === null && $url === null) {
                continue;
            }

            $rows[] = [
                'name' => $name ?? ($path !== null ? basename($path) : 'File '.($position + 1)),
                'path' => $path,
                'url' => $url,
            ];
        }

        return $rows;
    }

    private static function hasSummarySignal(array $device, array $summary): bool
    {
        foreach ([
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
            ...SummaryTestResultFields::KEYS,
            'next_step',
            'pk_status',
            'asin',
        ] as $key) {
            if (self::nullableString($summary[$key] ?? null) !== null) {
                return true;
            }
        }

        return self::nullableString($device['inventory_type'] ?? null) !== null
            || self::nullableString($device['inventory_number'] ?? null) !== null;
    }

    private static function classificationByType(): array
    {
        if (! Schema::hasTable('inventory_types') || ! Schema::hasColumn('inventory_types', 'data_classification')) {
            return [];
        }

        return InventoryType::query()
            ->pluck('data_classification', 'name')
            ->mapWithKeys(fn ($classification, $name) => [mb_strtolower(trim((string) $name)) => [(string) $classification]])
            ->map(fn ($values) => $values[0] ?? 'non_data_bearing')
            ->all();
    }

    private static function dataClassificationForType(?string $deviceType, array $classificationByType): string
    {
        $key = mb_strtolower(trim((string) $deviceType));

        return $key !== '' && isset($classificationByType[$key])
            ? (string) $classificationByType[$key]
            : 'non_data_bearing';
    }

    /**
     * @return array{id: ?int, name: ?string, email: ?string}
     */
    private static function auditRecord(array $record): array
    {
        $id = $record['id'] ?? null;

        return [
            'id' => is_numeric($id) ? (int) $id : null,
            'name' => self::nullableString($record['name'] ?? null),
            'email' => self::nullableString($record['email'] ?? null),
        ];
    }

    /**
     * @param  array<string, mixed>|null  $preserved
     */
    private static function summaryStringOrPreserved(array $summary, ?array $preserved, string $key): ?string
    {
        $fromSummary = self::nullableString($summary[$key] ?? null);
        if ($fromSummary !== null) {
            return $fromSummary;
        }

        return self::nullableString($preserved[$key] ?? null);
    }

    /**
     * @param  array<string, mixed>|null  $preserved
     */
    private static function summaryTimestampOrPreserved(array $summary, ?array $preserved, string $key): ?string
    {
        $fromSummary = self::timestamp($summary[$key] ?? null);
        if ($fromSummary !== null) {
            return $fromSummary;
        }

        return self::timestamp($preserved[$key] ?? null);
    }

    /**
     * @param  array<string, mixed>|null  $preserved
     */
    private static function summaryDateOrPreserved(array $summary, ?array $preserved, string $key): ?string
    {
        $fromSummary = self::date($summary[$key] ?? null);
        if ($fromSummary !== null) {
            return $fromSummary;
        }

        return self::date($preserved[$key] ?? null);
    }

    /**
     * @param  array<string, mixed>|null  $preserved
     * @return array<int, array<string, mixed>>
     */
    private static function summaryAdjustmentsOrPreserved(array $summary, ?array $preserved): array
    {
        $adjustments = array_values(array_filter(
            (array) ($summary['marketplace_adjustments'] ?? []),
            static fn ($item) => is_array($item),
        ));
        if ($adjustments !== []) {
            return $adjustments;
        }

        return array_values(array_filter(
            (array) ($preserved['marketplace_adjustments'] ?? []),
            static fn ($item) => is_array($item),
        ));
    }

    private static function nullableString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        if ($value instanceof \BackedEnum) {
            $value = $value->value;
        }
        if (is_bool($value)) {
            return $value ? '1' : '0';
        }
        if (is_scalar($value)) {
            $value = trim((string) $value);

            return $value === '' ? null : $value;
        }

        return null;
    }

    private static function intValue(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return is_numeric($value) ? (int) $value : null;
    }

    private static function decimalValue(mixed $value): ?float
    {
        if ($value === null || $value === '') {
            return null;
        }

        return is_numeric($value) ? (float) $value : null;
    }

    private static function linesText(array $values): ?string
    {
        $lines = collect($values)
            ->map(fn ($value) => self::nullableString($value))
            ->filter()
            ->values()
            ->all();

        return $lines === [] ? null : implode("\n", $lines);
    }

    private static function bool(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_string($value)) {
            return in_array(strtolower(trim($value)), ['1', 'true', 'yes', 'y', 'on'], true);
        }

        return ! empty($value);
    }

    private static function date(mixed $value): ?string
    {
        $value = self::nullableString($value);
        if ($value === null) {
            return null;
        }

        try {
            return Carbon::parse($value)->toDateString();
        } catch (\Throwable) {
            return null;
        }
    }

    private static function timestamp(mixed $value): ?string
    {
        $value = self::nullableString($value);
        if ($value === null) {
            return null;
        }

        try {
            return Carbon::parse($value)->toDateTimeString();
        } catch (\Throwable) {
            return null;
        }
    }
}
