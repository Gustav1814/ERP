<?php

namespace App\Http\Controllers\Api\CompanyPortal;

use App\Http\Controllers\Controller;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use App\Services\CompanyPortal\CompanyPortalPresenter;
use App\Services\Crm\OrderRelationalPayloadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortalOrdersController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();

        $page = max(1, (int) $request->input('page', 1));
        $perPage = min(max((int) $request->input('per_page', 20), 1), 100);

        $paginator = ErpOrder::query()
            ->where('company_id', $portalUser->company_id)
            ->latest('updated_at')
            ->paginate($perPage, ['*'], 'page', $page);

        OrderRelationalPayloadService::hydrateOrders(collect($paginator->items()));

        return response()->json([
            'data' => collect($paginator->items())
                ->map(fn (ErpOrder $order) => CompanyPortalPresenter::orderSummary($order))
                ->values()
                ->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Request $request, ErpOrder $order): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();

        if ((int) $order->company_id !== (int) $portalUser->company_id) {
            return response()->json(['message' => 'Order not found.'], 404);
        }

        return response()->json([
            'data' => CompanyPortalPresenter::orderDetail($order),
        ]);
    }
}
