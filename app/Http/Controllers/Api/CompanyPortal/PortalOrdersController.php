<?php

namespace App\Http\Controllers\Api\CompanyPortal;

use App\Http\Controllers\Controller;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use App\Services\CompanyPortal\CompanyPortalPresenter;
use App\Services\Crm\OrderCertificateService;
use App\Services\Crm\OrderRelationalPayloadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortalOrdersController extends Controller
{
    public function __construct(private readonly OrderCertificateService $certificateService) {}

    public function index(Request $request): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();

        $page = max(1, (int) $request->input('page', 1));
        $perPage = min(max((int) $request->input('per_page', 20), 1), 100);

        $paginator = ErpOrder::query()
            ->forCompany((int) $portalUser->company_id)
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

    public function show(Request $request, int $order): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();
        $portalOrder = ErpOrder::query()
            ->forCompany((int) $portalUser->company_id)
            ->findOrFail($order);

        return response()->json([
            'data' => CompanyPortalPresenter::orderDetail($portalOrder),
        ]);
    }

    public function certificateLink(Request $request, int $order, int $certificateIndex): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();
        $portalOrder = ErpOrder::query()
            ->forCompany((int) $portalUser->company_id)
            ->findOrFail($order);

        OrderRelationalPayloadService::hydrateOrder($portalOrder);
        $certificates = $this->certificateService->normalizeCertificates(
            (array) data_get($portalOrder->crm_payload_json, 'inventory_detail.certificates', []),
        );
        if (! array_key_exists($certificateIndex, $certificates)) {
            return response()->json(['message' => 'Certificate not found.'], 404);
        }

        $certificate = $certificates[$certificateIndex];
        $directUrl = trim((string) ($certificate['url'] ?? ''));
        if ($directUrl !== '') {
            return response()->json(['data' => ['url' => $directUrl]]);
        }

        $path = trim((string) ($certificate['path'] ?? ''));
        if ($path === '' || ! $this->certificateService->certificateExists($path)) {
            return response()->json(['message' => 'Certificate file is missing.'], 404);
        }

        try {
            $url = $this->certificateService->accessibleUrl(
                $path,
                trim((string) ($certificate['name'] ?? 'certificate.pdf')),
                (string) $request->query('download', '') === '1',
            );
        } catch (\Throwable $e) {
            report($e);

            return response()->json(['message' => 'Unable to generate certificate link.'], 500);
        }

        return response()->json(['data' => ['url' => $url]]);
    }
}
