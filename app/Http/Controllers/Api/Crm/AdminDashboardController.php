<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Crm\AdminDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminDashboardController extends Controller
{
    public function __construct(private readonly AdminDashboardService $dashboardService) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);
        abort_unless($this->isAdminDashboardUser($user), 403);

        $permissions = $user->getAllPermissions()->pluck('name')->all();

        return response()->json([
            'data' => $this->dashboardService->build($user, $permissions),
        ]);
    }

    private function isAdminDashboardUser(User $user): bool
    {
        return $user->hasRole('Admin', 'sanctum')
            || $user->hasRole('Admin')
            || $user->hasRole('Super Admin', 'sanctum')
            || $user->hasRole('Super Admin');
    }
}
