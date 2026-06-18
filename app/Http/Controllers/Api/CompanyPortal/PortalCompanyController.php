<?php

namespace App\Http\Controllers\Api\CompanyPortal;

use App\Http\Controllers\Controller;
use App\Models\Crm\Company;
use App\Models\Crm\CompanyUser;
use App\Services\CompanyPortal\CompanyPortalPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortalCompanyController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        /** @var CompanyUser $portalUser */
        $portalUser = $request->user();
        $company = Company::query()
            ->with(['addresses', 'users'])
            ->findOrFail($portalUser->company_id);

        return response()->json([
            'data' => CompanyPortalPresenter::company($company),
        ]);
    }
}
