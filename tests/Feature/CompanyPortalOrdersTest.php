<?php

namespace Tests\Feature;

use App\Models\Crm\Company;
use App\Models\Crm\ErpOrder;

class CompanyPortalOrdersTest extends CompanyPortalTestCase
{
    public function test_portal_user_can_list_and_view_own_orders(): void
    {
        $user = $this->createPortalUser();
        $company = Company::query()->findOrFail($user->company_id);
        $order = $this->createOrderFor($company, ['source_order_id' => 'ORD-9001']);

        $list = $this->withToken($this->portalToken($user))
            ->getJson('/api/v1/company-portal/orders');

        $list->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.source_order_id', 'ORD-9001');

        $this->withToken($this->portalToken($user))
            ->getJson("/api/v1/company-portal/orders/{$order->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $order->id)
            ->assertJsonPath('data.source_order_id', 'ORD-9001');
    }

    public function test_portal_user_cannot_view_other_company_order(): void
    {
        $user = $this->createPortalUser();
        $otherCompany = Company::query()->create(['name' => 'Rival Co']);
        $foreignOrder = $this->createOrderFor($otherCompany);

        $this->withToken($this->portalToken($user))
            ->getJson("/api/v1/company-portal/orders/{$foreignOrder->id}")
            ->assertNotFound();
    }
}
