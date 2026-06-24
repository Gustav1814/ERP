<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Services\Crm\DashboardSummaryQueries;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardSummaryController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user, 401);

        $summary = DashboardSummaryQueries::build();

        return response()->json([
            'data' => [
                'companies_count' => $summary['companies_count'],
                'orders_count' => $summary['orders_count'],
                'in_progress' => $summary['in_progress'],
                'completed' => $summary['completed'],
                'new_companies' => $summary['new_companies'],
                'new_from_crm_24h' => $summary['new_from_crm_24h'],
                'last_7_days' => $summary['last_7_days'],
                'recent_orders' => $summary['recent_orders'],
                'industry_data' => $summary['industry_data'],
            ],
        ]);
    }
}
