<?php

namespace App\Http\Controllers\Api\CompanyPortal;

use App\Http\Controllers\Controller;
use App\Models\Crm\CompanyUser;
use App\Services\CompanyPortal\CompanyPortalDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortalDashboardController extends Controller
{
    public function __construct(private readonly CompanyPortalDashboardService $dashboardService) {}

    public function show(Request $request): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();

        return response()->json([
            'data' => $this->dashboardService->build($portalUser),
        ]);
    }
}
