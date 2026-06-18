<?php

namespace App\Services\CompanyPortal;

use App\Models\Crm\Company;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use App\Services\Crm\OrderRelationalPayloadService;
use Illuminate\Support\Collection;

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
                    'postal_code' => (string) ($address->postal_code ?? ''),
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
            'needs_attention' => self::orderNeedsAttention($order, $statuses),
        ];
    }

    /** @return array<string, mixed> */
    public static function orderDetail(ErpOrder $order): array
    {
        $order->loadMissing(['company.addresses', 'detailRows']);
        OrderRelationalPayloadService::hydrateOrders(collect([$order]));

        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $summaryTable = (array) ($inventoryDetail['summary_table'] ?? []);
        $roughWeight = (array) ($inventoryDetail['rough_weight'] ?? []);

        $customerSummaryRows = collect($summaryTable)
            ->map(fn ($row) => self::customerSafeSummaryRow((array) $row))
            ->values()
            ->all();

        return array_merge(self::orderSummary($order), [
            'message' => (string) ($order->message ?? ''),
            'pickup_notes' => (string) ($order->pickup_notes ?? ''),
            'pickup_inbound_count' => $order->pickup_inbound_count,
            'pickup_total_weight_lbs' => $order->pickup_total_weight_lbs,
            'data_destruction_type' => (string) ($order->data_destruction_type ?? ''),
            'qualify_status' => (string) ($order->qualify_status ?? ''),
            'summary_rows' => $customerSummaryRows,
            'rough_weight' => self::customerSafeRoughWeight($roughWeight),
            'attachments' => self::customerSafeMedia((array) ($order->attachments_json ?? [])),
            'pickup_photos' => self::customerSafeMedia((array) ($order->pickup_photos_json ?? [])),
            'certificates' => self::customerSafeCertificates($payload),
        ]);
    }

    /** @param  array<int, string>  $statuses */
    public static function orderNeedsAttention(ErpOrder $order, array $statuses = []): bool
    {
        $statuses = $statuses ?: self::orderStatuses($order);
        $pickupDate = optional($order->pickup_date);
        if ($pickupDate && $pickupDate->isPast() && ! $order->picked_up_at) {
            return true;
        }

        foreach ($statuses as $status) {
            if (is_string($status) && (str_contains($status, 'pending') || str_contains($status, 'in_progress'))) {
                return true;
            }
        }

        return false;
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
        if ($order->relationLoaded('detailRows')) {
            return $order->detailRows->count();
        }

        return (int) $order->detailRows()->count();
    }

    public static function documentCount(ErpOrder $order): int
    {
        $payload = OrderRelationalPayloadService::payloadForOrder($order);
        $certificates = (array) ($payload['certificates'] ?? []);
        $pickupPhotos = (array) ($order->pickup_photos_json ?? []);
        $attachments = (array) ($order->attachments_json ?? []);

        return count($certificates) + count($pickupPhotos) + count($attachments);
    }

    /** @param  array<string, mixed>  $row */
    private static function customerSafeSummaryRow(array $row): array
    {
        $allow = [
            'device_type', 'order_id', 'serial_number', 'location', 'part_number', 'model_type',
            'processor', 'gpu', 'ram', 'storage', 'os', 'battery_health', 'display', 'touch',
            'cosmetic_condition_grade', 'data_wipe_enabled', 'data_wipe_calendar', 'next_step', 'notes',
        ];

        return collect($allow)
            ->mapWithKeys(fn ($key) => [$key => $row[$key] ?? null])
            ->all();
    }

    /** @param  array<string, mixed>  $roughWeight */
    private static function customerSafeRoughWeight(array $roughWeight): array
    {
        return [
            'total_weight_lbs' => $roughWeight['total_weight_lbs'] ?? $roughWeight['pickup_total_weight_lbs'] ?? null,
            'rows' => collect((array) ($roughWeight['rows'] ?? []))
                ->map(fn ($row) => [
                    'device_type' => $row['device_type'] ?? null,
                    'quantity' => $row['quantity'] ?? null,
                    'weight_lbs' => $row['weight_lbs'] ?? null,
                ])
                ->values()
                ->all(),
        ];
    }

    /** @param  array<int, mixed>  $items */
    private static function customerSafeMedia(array $items): array
    {
        return collect($items)
            ->map(fn ($item) => [
                'name' => is_array($item) ? ($item['name'] ?? null) : null,
                'url' => is_array($item) ? ($item['url'] ?? null) : null,
            ])
            ->filter(fn ($item) => ! empty($item['url']) || ! empty($item['name']))
            ->values()
            ->all();
    }

    /** @param  array<string, mixed>  $payload */
    private static function customerSafeCertificates(array $payload): array
    {
        return collect((array) ($payload['certificates'] ?? []))
            ->map(fn ($cert) => [
                'name' => is_array($cert) ? ($cert['name'] ?? 'Certificate') : 'Certificate',
                'url' => is_array($cert) ? ($cert['url'] ?? null) : null,
            ])
            ->filter(fn ($cert) => ! empty($cert['url']))
            ->values()
            ->all();
    }
}
