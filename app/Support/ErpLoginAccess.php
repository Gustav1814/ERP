<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Collection;

/** Rules for who may sign in to the ERP admin console (not the pickup field app). */
final class ErpLoginAccess
{
    public static function isSuperAdmin(User $user): bool
    {
        if (! method_exists($user, 'hasRole')) {
            return false;
        }

        return $user->hasRole('Super Admin', 'sanctum') || $user->hasRole('Super Admin');
    }

    /**
     * Pickup-only accounts must use the Pickup app, not ERP admin login.
     * If the account has pickup.access plus any additional permission(s),
     * allow ERP login.
     * Super Admin is always allowed.
     *
     * @param  Collection<int, string>|array<int, string>  $permissionNames
     */
    public static function blocksErpLogin(User $user, Collection|array $permissionNames): bool
    {
        if (self::isSuperAdmin($user)) {
            return false;
        }

        $names = $permissionNames instanceof Collection
            ? $permissionNames->values()->all()
            : array_values($permissionNames);

        if (! in_array('pickup.access', $names, true)) {
            return false;
        }

        $extraPermissions = array_values(array_filter(
            $names,
            static fn (string $name): bool => $name !== 'pickup.access'
        ));

        return $extraPermissions === [];
    }

    public static function erpLoginDeniedMessage(): string
    {
        return 'This account is limited to Pickup access and cannot sign in to the ERP console. Use the Pickup app or contact an administrator.';
    }
}
