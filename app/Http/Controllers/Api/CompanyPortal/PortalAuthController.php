<?php

namespace App\Http\Controllers\Api\CompanyPortal;

use App\Http\Controllers\Controller;
use App\Models\Crm\CompanyUser;
use App\Services\CompanyPortal\CompanyPortalPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class PortalAuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $email = strtolower((string) $credentials['email']);
        $portalUser = CompanyUser::query()
            ->with(['company'])
            ->whereHas('company')
            ->whereRaw('LOWER(email) = ?', [$email])
            ->where('portal_enabled', true)
            ->first();

        if (! $portalUser || ! $portalUser->password || ! Hash::check($credentials['password'], (string) $portalUser->password)) {
            return response()->json([
                'message' => 'Invalid portal credentials.',
            ], 401);
        }

        $portalUser->forceFill(['last_login_at' => now()])->save();

        $portalUser->tokens()->where('name', 'company-portal')->delete();
        $token = $portalUser->createToken('company-portal', ['company-portal'])->plainTextToken;

        return response()->json([
            'token' => $token,
            'data' => CompanyPortalPresenter::portalUser($portalUser),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();
        $portalUser->loadMissing(['company.addresses', 'company.users']);

        return response()->json([
            'data' => CompanyPortalPresenter::portalUser($portalUser),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user && method_exists($user, 'currentAccessToken') && $user->currentAccessToken()) {
            $user->currentAccessToken()->delete();
        }

        return response()->json(['status' => 'ok']);
    }
}
