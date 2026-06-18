<?php

namespace Tests\Feature;

use App\Models\Crm\Company;
use App\Models\Crm\ErpOrder;

class CompanyPortalDashboardTest extends CompanyPortalTestCase
{
    public function test_dashboard_returns_company_scoped_metrics(): void
    {
        $user = $this->createPortalUser();
        $company = Company::query()->findOrFail($user->company_id);
        $this->createOrderFor($company, ['status' => 'scheduled', 'title' => 'Pickup Batch A']);
        $this->createOrderFor($company, ['status' => 'serialization_completed', 'title' => 'Completed Batch']);

        $otherCompany = Company::query()->create(['name' => 'Other Co']);
        $this->createOrderFor($otherCompany, ['title' => 'Hidden Order']);

        $response = $this->withToken($this->portalToken($user))
            ->getJson('/api/v1/company-portal/dashboard');

        $response->assertOk()
            ->assertJsonPath('data.company.name', 'Acme Recycling')
            ->assertJsonPath('data.metrics.total_orders', 2)
            ->assertJsonStructure([
                'data' => [
                    'overall_status',
                    'metrics',
                    'upcoming_pickups',
                    'recent_orders',
                    'recent_activity',
                    'inventory',
                    'documents',
                ],
            ]);
    }
}
