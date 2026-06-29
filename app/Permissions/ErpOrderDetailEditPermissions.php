<?php

namespace App\Permissions;

/** Granular order-detail section edit permissions (PATCH without full orders.edit). */
final class ErpOrderDetailEditPermissions
{
    public const ROUGH_WEIGHT_EDIT = 'orders.detail.rough_weight.edit';

    public const SUMMARY_TABLE_EDIT = 'orders.detail.summary_table.edit';

    /** @var list<string> */
    public const LEGACY_ROUGH_WEIGHT_EDIT = ['orders.detail.sorting.edit'];

    /** @var list<string> */
    public const LEGACY_SUMMARY_TABLE_EDIT = ['orders.detail.summary.edit'];

    public const ALL = [
        'orders.detail.contact.edit',
        'orders.detail.pickup.edit',
        'orders.detail.status.edit',
        'orders.detail.inbound.edit',
        'orders.detail.services.edit',
        'orders.detail.certificates.edit',
        'orders.detail.itad.edit',
        self::ROUGH_WEIGHT_EDIT,
        self::SUMMARY_TABLE_EDIT,
        ...self::LEGACY_ROUGH_WEIGHT_EDIT,
        ...self::LEGACY_SUMMARY_TABLE_EDIT,
    ];

    /** @var array<string, list<string>> */
    public const TOP_LEVEL_KEYS = [
        'orders.detail.services.edit' => [
            'services',
            'serialization_services',
            'record_services_selection_update',
            'lock_services_selection',
        ],
        self::ROUGH_WEIGHT_EDIT => [
            'complete_serialization',
            'lock_rough_summary',
            'unlock_rough_summary',
        ],
        'orders.detail.sorting.edit' => [
            'complete_serialization',
            'lock_rough_summary',
            'unlock_rough_summary',
        ],
        self::SUMMARY_TABLE_EDIT => [
            'lock_summary_table',
            'unlock_summary_table',
            'summary_row_baselines',
            'summary_row_deleted_keys',
        ],
        'orders.detail.summary.edit' => [
            'lock_summary_table',
            'unlock_summary_table',
            'summary_row_baselines',
            'summary_row_deleted_keys',
        ],
        'orders.detail.pickup.edit' => [
            'pickup_address_id',
            'pickup_inbound_source',
            'pickup_inbound_count',
            'pickup_total_weight_lbs',
            'message',
        ],
    ];

    /** @var array<string, list<string>> */
    public const INVENTORY_DETAIL_KEYS = [
        'orders.detail.pickup.edit' => [
            'pickup_by',
            'tracking_number',
            'account_manager',
            'delivered_date',
            'bol',
        ],
        self::ROUGH_WEIGHT_EDIT => [
            'rough_summary',
        ],
        'orders.detail.sorting.edit' => [
            'rough_summary',
        ],
        self::SUMMARY_TABLE_EDIT => [
            'devices',
            'simple_summary',
            'summary',
            'summary_layout',
        ],
        'orders.detail.summary.edit' => [
            'devices',
            'simple_summary',
            'summary',
            'summary_layout',
        ],
        'orders.detail.certificates.edit' => [
            'certificates',
        ],
    ];

    /** Middleware: orders.edit, any leaf status update, or any section edit permission. */
    public static function orderPatchMiddleware(): string
    {
        return 'permission:orders.edit|'
            .implode('|', ErpStatusUpdatePermissions::ALL)
            .'|'
            .implode('|', self::uniqueEditPermissions())
            .',sanctum';
    }

    /** @return list<string> */
    public static function uniqueEditPermissions(): array
    {
        return array_values(array_unique(self::ALL));
    }

    public static function userCanEditRoughWeight(?\Illuminate\Contracts\Auth\Authenticatable $user): bool
    {
        if (! $user) {
            return false;
        }
        if ($user->can('orders.edit') || $user->can(self::ROUGH_WEIGHT_EDIT)) {
            return true;
        }

        foreach (self::LEGACY_ROUGH_WEIGHT_EDIT as $legacy) {
            if ($user->can($legacy)) {
                return true;
            }
        }

        return false;
    }

    public static function userCanEditSummaryTable(?\Illuminate\Contracts\Auth\Authenticatable $user): bool
    {
        if (! $user) {
            return false;
        }
        if ($user->can('orders.edit') || $user->can(self::SUMMARY_TABLE_EDIT)) {
            return true;
        }

        foreach (self::LEGACY_SUMMARY_TABLE_EDIT as $legacy) {
            if ($user->can($legacy)) {
                return true;
            }
        }

        return false;
    }
}
