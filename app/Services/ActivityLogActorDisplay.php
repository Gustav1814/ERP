<?php

namespace App\Services;

use App\Models\User;

class ActivityLogActorDisplay
{
    /** @var array<int, string> */
    private const ROLE_LIKE_LABELS = ['super admin', 'admin', 'staff'];

    public static function resolve(?User $user): string
    {
        if (! $user) {
            return 'System';
        }

        $name = trim((string) $user->name);
        $email = trim((string) $user->email);

        if ($name !== '' && method_exists($user, 'getRoleNames')) {
            $roles = $user->getRoleNames()->values()->all();
            if (! in_array($name, $roles, true)) {
                return $name;
            }
        } elseif ($name !== '' && ! self::isRoleLikeLabel($name)) {
            return $name;
        }

        if ($email !== '') {
            return $email;
        }

        return $name !== '' ? $name : 'System';
    }

    public static function isRoleLikeLabel(string $label): bool
    {
        return in_array(strtolower(trim($label)), self::ROLE_LIKE_LABELS, true);
    }
}
