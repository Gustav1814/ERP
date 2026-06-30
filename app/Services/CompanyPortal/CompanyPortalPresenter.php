<?php

namespace App\Services\CompanyPortal;

use App\Models\Crm\Company;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderRelationalPayloadService;

class CompanyPortalPresenter
{
    /** @return array<string, mixed> */
    public static function portalUser(CompanyUser $user): array
    {
        $company = $user->company;

        return [
            'id' => (int) $user->id,
            'name' => (string) $user->name,
            'email' => strtolower((string) ($user->email ?? '')),
            'phone' => (string) ($user->phone ?? ''),
            'role' => (string) ($user->role ?? ''),
            'is_primary' => (bool) $user->is_primary,
            'company' => $company ? self::company($company) : null,
        ];
    }

    /** @return array<string, mixed> */
    public static function company(Company $company): array
    {
        $company->loadMissing(['addresses', 'users']);

        return [
            'id' => (int) $company->id,
            'name' => (string) $company->name,
            'primary_contact_name' => (string) ($company->primary_contact_name ?? ''),
            'project_manager' => (string) ($company->project_manager ?? ''),
            'primary_email' => (string) ($company->primary_email ?? ''),
            'primary_phone' => (string) ($company->primary_phone ?? ''),
            'customer_type' => (string) ($company->customer_type ?? ''),
            'addresses' => $company->addresses
                ->map(fn ($address) => [
                    'id' => (int) $address->id,
                    'kind' => (string) $address->kind,
                    'line1' => (string) $address->line1,
                    'line2' => (string) ($address->line2 ?? ''),
                    'city' => (string) ($address->city ?? ''),
                    'state' => (string) ($address->state ?? ''),
                    'postal_code' => (string) ($address->zip ?? ''),
                    'country' => (string) ($address->country ?? ''),
                ])
                ->values()
                ->all(),
            'contacts' => $company->users
                ->map(fn (CompanyUser $contact) => [
                    'id' => (int) $contact->id,
                    'name' => (string) $contact->name,
                    'email' => (string) ($contact->email ?? ''),
                    'phone' => (string) ($contact->phone ?? ''),
                    'role' => (string) ($contact->role ?? ''),
                    'is_primary' => (bool) $contact->is_primary,
                ])
                ->values()
                ->all(),
        ];
    }

    /** @return array<string, mixed> */
    public static function orderSummary(ErpOrder $order): array
    {
        $statuses = self::orderStatuses($order);

        return [
            'id' => (int) $order->id,
            'source_order_id' => (string) ($order->source_order_id ?? ''),
            'title' => (string) ($order->title ?? ''),
            'status' => (string) ($order->status?->value ?? $order->status ?? ''),
            'statuses' => $statuses,
            'type_of_equipment' => (string) ($order->type_of_equipment ?? ''),
            'quantity' => $order->quantity,
            'pickup_date' => optional($order->pickup_date)->format('Y-m-d'),
            'start_date' => optional($order->start_date)->format('Y-m-d'),
            'picked_up_at' => optional($order->picked_up_at)?->toIso8601String(),
            'serialization_pending_at' => optional($order->serialization_pending_at)?->toIso8601String(),
            'updated_at' => optional($order->updated_at)?->toIso8601String(),
            'created_at' => optional($order->created_at)?->toIso8601String(),
            'summary_row_count' => self::summaryRowCount($order),
            'document_count' => self::documentCount($order),
        ];
    }

    /** @return array<string, mixed> */
    public static function orderDetail(ErpOrder $order): array
    {
        OrderRelationalPayloadService::hydrateOrders(collect([$order]));

        return array_merge(self::orderSummary($order), [
            'message' => (string) ($order->message ?? ''),
            'pickup_notes' => (string) ($order->pickup_notes ?? ''),
            'pickup_inbound_count' => $order->pickup_inbound_count,
            'pickup_total_weight_lbs' => $order->pickup_total_weight_lbs,
            'recorded_weight_lbs' => self::recordedWeightLbs($order),
            'data_destruction_type' => (string) ($order->data_destruction_type ?? ''),
            'qualify_status' => (string) ($order->qualify_status ?? ''),
            'selected_services' => self::selectedServices($order),
            'selected_serialization_services' => self::selectedSerializationServices($order),
            'summary_rows' => self::inventoryRows($order),
            'rough_weight' => self::roughWeight($order),
            'attachments' => self::availableMedia((array) ($order->attachments_json ?? [])),
            'pickup_photos' => self::availableMedia((array) ($order->pickup_photos_json ?? [])),
            'certificates' => self::certificates($order),
        ]);
    }

    /** @return array<int, string> */
    public static function orderStatuses(ErpOrder $order): array
    {
        $current = $order->current_statuses;
        if (is_array($current) && $current !== []) {
            return array_values(array_filter(array_map('strval', $current)));
        }

        $legacy = $order->statuses;
        if (is_array($legacy) && $legacy !== []) {
            return array_values(array_filter(array_map('strval', $legacy)));
        }

        $primary = $order->status?->value ?? $order->status;

        return $primary ? [(string) $primary] : [];
    }

    public static function summaryRowCount(ErpOrder $order): int
    {
        return count(self::inventoryRows($order));
    }

    public static function documentCount(ErpOrder $order): int
    {
        return count(self::certificates($order))
            + count(self::availableMedia((array) ($order->pickup_photos_json ?? [])))
            + count(self::availableMedia((array) ($order->attachments_json ?? [])));
    }

    /** @return array<int, array<string, mixed>> */
    public static function detailedInventoryRows(ErpOrder $order): array
    {
        $inventory = self::inventoryDetail($order);
        $legacyRows = (array) ($inventory['summary_table'] ?? []);
        if ($legacyRows !== []) {
            return collect($legacyRows)
                ->filter(fn ($row) => is_array($row))
                ->map(fn ($row) => self::customerSafeSummaryRow($row))
                ->filter()
                ->values()
                ->all();
        }

        $devices = collect((array) ($inventory['devices'] ?? []))
            ->filter(fn ($device) => is_array($device))
            ->map(fn ($device) => self::customerSafeSummaryRow(array_merge(
                [
                    'inventory_type' => $device['inventory_type'] ?? null,
                    'inventory_number' => $device['inventory_number'] ?? null,
                ],
                (array) ($device['summary'] ?? []),
            )))
            ->filter()
            ->values()
            ->all();
        if ($devices !== []) {
            return $devices;
        }

        $legacySummary = self::customerSafeSummaryRow((array) ($inventory['summary'] ?? []));

        return $legacySummary === [] ? [] : [$legacySummary];
    }

    /** @return array<int, array<string, mixed>> */
    public static function inventoryRows(ErpOrder $order): array
    {
        $detailed = self::detailedInventoryRows($order);
        if ($detailed !== []) {
            return $detailed;
        }

        $inventory = self::inventoryDetail($order);
        $simple = self::aggregateInventoryRows((array) ($inventory['simple_summary'] ?? []));
        if ($simple !== []) {
            return $simple;
        }

        return self::aggregateInventoryRows((array) data_get($inventory, 'rough_summary.lines', []));
    }

    /** @return array<string, mixed> */
    public static function roughWeight(ErpOrder $order): array
    {
        $lines = self::aggregateInventoryRows(
            (array) data_get(self::inventoryDetail($order), 'rough_summary.lines', []),
        );
        $weights = collect($lines)
            ->pluck('weight_lbs')
            ->filter(fn ($weight) => is_numeric($weight));

        $result = ['rows' => $lines];
        if ($weights->isNotEmpty()) {
            $result['total_weight_lbs'] = round($weights->sum(fn ($weight) => (float) $weight), 2);
        }

        return $result;
    }

    public static function recordedWeightLbs(ErpOrder $order): ?float
    {
        if (is_numeric($order->pickup_total_weight_lbs)) {
            return round((float) $order->pickup_total_weight_lbs, 2);
        }

        $inventory = self::inventoryDetail($order);
        foreach (['simple_summary', 'rough_summary.lines'] as $path) {
            $weights = collect((array) data_get($inventory, $path, []))
                ->pluck('weight_lbs')
                ->filter(fn ($weight) => is_numeric($weight));
            if ($weights->isNotEmpty()) {
                return round($weights->sum(fn ($weight) => (float) $weight), 2);
            }
        }

        return null;
    }

    /** @return array<int, string> */
    public static function selectedServices(ErpOrder $order): array
    {
        return self::serviceList((array) data_get($order->crm_payload_json, 'manual.services', []));
    }

    /** @return array<int, string> */
    public static function selectedSerializationServices(ErpOrder $order): array
    {
        return self::serviceList((array) data_get($order->crm_payload_json, 'manual.serialization_services', []));
    }

    /** @return array<int, array{index: int, name: mixed, url: mixed}> */
    public static function certificates(ErpOrder $order): array
    {
        return collect((array) (self::inventoryDetail($order)['certificates'] ?? []))
            ->filter(fn ($item) => is_array($item) && (! empty($item['path']) || ! empty($item['url'])))
            ->values()
            ->map(fn ($item, $index) => [
                'index' => $index,
                'name' => $item['name'] ?? (empty($item['path']) ? null : basename((string) $item['path'])),
                'url' => $item['url'] ?? null,
            ])
            ->all();
    }

    /** @return array<int, array{name: mixed, url: mixed}> */
    public static function availableMedia(array $items): array
    {
        return collect($items)
            ->filter(fn ($item) => is_array($item) && ! empty($item['url']))
            ->map(fn ($item) => [
                'name' => $item['name'] ?? null,
                'url' => $item['url'],
            ])
            ->values()
            ->all();
    }

    /** @return array<string, mixed> */
    private static function inventoryDetail(ErpOrder $order): array
    {
        $payload = (array) ($order->crm_payload_json ?? []);

        return (array) ($payload['inventory_detail'] ?? []);
    }

    /** @param  array<string, mixed>  $row */
    private static function customerSafeSummaryRow(array $row): array
    {
        $allow = [
            'inventory_type', 'inventory_number', 'device_type', 'order_id', 'serial_number', 'location', 'part_number', 'model_type',
            'processor', 'gpu', 'ram', 'storage', 'os', 'battery_health', 'display', 'touch',
            'cosmetic_condition_grade', 'data_wipe_enabled', 'data_wipe_calendar', 'erasure_method_1', 'erasure_result_1', 'next_step', 'notes',
            'hdd_model', 'hdd_serial_number', 'secondary_hdd_model', 'secondary_hdd_serial_number',
            'quantity', 'weight_lbs',
        ];

        return collect($allow)
            ->mapWithKeys(fn ($key) => [$key => $row[$key] ?? null])
            ->filter(fn ($value) => $value !== null && $value !== '')
            ->all();
    }

    /** @param  array<int, mixed>  $rows */
    private static function aggregateInventoryRows(array $rows): array
    {
        return collect($rows)
            ->filter(fn ($row) => is_array($row))
            ->map(fn ($row) => self::customerSafeSummaryRow([
                'device_type' => $row['device_type'] ?? null,
                'quantity' => $row['quantity'] ?? $row['count'] ?? null,
                'weight_lbs' => $row['weight_lbs'] ?? null,
            ]))
            ->filter()
            ->values()
            ->all();
    }

    /** @param  array<int, mixed>  $services */
    private static function serviceList(array $services): array
    {
        return collect($services)
            ->map(fn ($service) => trim((string) $service))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
}
