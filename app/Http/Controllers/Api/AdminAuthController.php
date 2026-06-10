<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\ErpLoginAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Permission;

class AdminAuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $email = strtolower((string) $credentials['email']);
        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

        if (!$user || !Hash::check($credentials['password'], (string) $user->password)) {
            return response()->json([
                'message' => 'Invalid admin credentials.',
            ], 401);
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

        $token = $user->createToken('erp-login')->plainTextToken;

        return response()->json([
            'token' => $token,
            'id' => $user->id,
            'name' => (string) $user->name,
            'email' => strtolower((string) $user->email),
            'roles' => $roles,
            'permissions' => $permissions,
            'is_super_admin' => $isSuperAdmin,
            'must_change_password' => (bool) ($user->must_change_password ?? false),
        ]);
    }
}
