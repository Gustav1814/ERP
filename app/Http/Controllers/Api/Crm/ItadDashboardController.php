<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Permissions\ErpOrderViewPermissions;
use App\Services\Crm\ItadDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ItadDashboardController extends Controller
{
    public function __construct(private readonly ItadDashboardService $dashboardService) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);

        $permissions = $user->getAllPermissions()->pluck('name')->all();
        $hasItadAccess = collect(ErpOrderViewPermissions::ITAD_VIEW)
            ->contains(fn (string $permission) => in_array($permission, $permissions, true));
        abort_unless($hasItadAccess, 403);

        return response()->json([
            'data' => $this->dashboardService->build($user),
        ]);
    }
}
