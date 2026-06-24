<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Permissions\ErpOrderViewPermissions;
use App\Services\Crm\DockDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DockDashboardController extends Controller
{
    public function __construct(private readonly DockDashboardService $dashboardService) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);
        abort_unless($this->canAccessDockDashboard($user), 403);

        return response()->json([
            'data' => $this->dashboardService->build(),
        ]);
    }

    private function canAccessDockDashboard(User $user): bool
    {
        if ($user->hasRole('Dock Staff', 'sanctum') || $user->hasRole('Dock Staff')) {
            return true;
        }
        if ($user->hasRole('Super Admin', 'sanctum') || $user->hasRole('Super Admin')) {
            return true;
        }

        $permissions = $user->getAllPermissions()->pluck('name')->all();

        return collect(ErpOrderViewPermissions::INBOUND_VIEW)
            ->contains(fn (string $permission) => in_array($permission, $permissions, true));
    }
}
