<?php

namespace App\Permissions;

use App\Models\Crm\Company;
use Illuminate\Contracts\Auth\Authenticatable;

/** Permissions that allow reading an order (GET /orders/{id}, asset links, etc.). */
final class ErpOrderViewPermissions
{
    public const CONTACT_VIEW = 'orders.detail.contact.view';

    /** @var list<string> */
    public const DETAIL_VIEW = [
        self::CONTACT_VIEW,
        'orders.detail.pickup.view',
        'orders.detail.status.view',
        'orders.detail.inbound.view',
        'orders.detail.services.view',
        'orders.detail.certificates.view',
        'orders.detail.itad.view',
        'orders.detail.rough_weight.view',
        'orders.detail.summary_table.view',
        'orders.detail.sorting.view',
        'orders.detail.summary.view',
    ];

    /** @var list<string> */
    public const INBOUND_VIEW = [
        'inbound.dock_received.view',
        'inbound.pending.view',
        'inbound.sorting_in_progress.view',
        'inbound.sorting_complete.view',
    ];

    /** @var list<string> */
    public const ITAD_VIEW = [
        'itad.serialization.view',
        'itad.data_wipe.view',
        'itad.physical_destruction.view',
        'itad.buyback.view',
    ];

    /** @var list<string> */
    public const LEGACY_NAV = [
        'serialization.view',
        'inbound.view',
        'inhouse.view',
    ];

    /** @return list<string> */
    public static function all(): array
    {
        return array_values(array_unique([
            'orders.view',
            'orders.edit',
            'orders.create',
            'orders.upload_certificates',
            'marketplace.view',
            'orders.detail.marketplace.edit',
            ...self::DETAIL_VIEW,
            ...ErpOrderDetailEditPermissions::uniqueEditPermissions(),
            ...self::INBOUND_VIEW,
            ...ErpStatusUpdatePermissions::ALL,
            ...self::ITAD_VIEW,
            ...self::LEGACY_NAV,
        ]));
    }

    public static function middleware(): string
    {
        return 'permission:'.implode('|', self::all()).',sanctum';
    }

    public static function userCanViewContact(?Authenticatable $user): bool
    {
        if (! $user) {
            return false;
        }

        return $user->can(self::CONTACT_VIEW);
    }

    public static function redactCompanyContactFields(Company $company): void
    {
        $company->forceFill([
            'primary_contact_name' => null,
            'primary_email' => null,
            'primary_phone' => null,
            'primary_contact_user_id' => null,
        ]);

        if (! $company->relationLoaded('users')) {
            return;
        }

        foreach ($company->users as $companyUser) {
            $companyUser->forceFill([
                'name' => null,
                'email' => null,
                'phone' => null,
            ]);
        }
    }
}
