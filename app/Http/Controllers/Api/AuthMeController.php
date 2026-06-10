<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\ErpLoginAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Spatie\Permission\Models\Permission;

class AuthMeController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $roles = method_exists($user, 'getRoleNames') ? $user->getRoleNames()->values() : collect();

        $isSuperAdmin = ErpLoginAccess::isSuperAdmin($user);

        if ($isSuperAdmin) {
            $permissions = Permission::query()->where('guard_name', 'sanctum')->pluck('name')->values();
        } else {
            $permissions = method_exists($user, 'getAllPermissions')
                ? $user->getAllPermissions()->pluck('name')->values()
                : collect();
        }

        if (ErpLoginAccess::blocksErpLogin($user, $permissions)) {
            return response()->json([
                'message' => ErpLoginAccess::erpLoginDeniedMessage(),
            ], 403);
        }

        return response()->json([
            'data' => [
                'id' => $user->id,
                'name' => (string) $user->name,
                'email' => (string) $user->email,
                'roles' => $roles,
                'permissions' => $permissions,
                'is_super_admin' => $isSuperAdmin,
                'must_change_password' => (bool) ($user->must_change_password ?? false),
            ],
        ]);
    }
}
