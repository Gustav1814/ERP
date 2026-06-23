<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Services\Crm\MarketplaceDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MarketplaceDashboardController extends Controller
{
    public function __construct(private readonly MarketplaceDashboardService $dashboardService) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);
        abort_unless($user->can('marketplace.view'), 403);

        return response()->json([
            'data' => $this->dashboardService->build($user),
        ]);
    }
}
