<?php

namespace Tests\Feature;

use App\Models\Crm\Company;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

abstract class CompanyPortalTestCase extends TestCase
{
    use DatabaseTransactions;

    protected function createPortalUser(array $overrides = []): CompanyUser
    {
        $company = Company::query()->create([
            'name' => 'Acme Recycling',
            'primary_contact_name' => 'Jane Doe',
            'project_manager' => 'Alex Manager',
            'primary_email' => 'ops@acme.test',
            'primary_phone' => '555-0100',
            'customer_type' => 'enterprise',
        ]);

        return CompanyUser::query()->create(array_merge([
            'company_id' => $company->id,
            'name' => 'Jane Doe',
            'email' => 'jane@acme.test',
            'phone' => '555-0101',
            'role' => 'Primary Contact',
            'is_primary' => true,
            'password' => Hash::make('portal-pass-123'),
            'portal_enabled' => true,
        ], $overrides));
    }

    protected function portalToken(CompanyUser $user): string
    {
        return $user->createToken('company-portal', ['company-portal'])->plainTextToken;
    }

    protected function createOrderFor(Company $company, array $overrides = []): ErpOrder
    {
        return ErpOrder::query()->create(array_merge([
            'company_id' => $company->id,
            'source_order_id' => 'ORD-1001',
            'title' => 'Laptop Buyback Batch',
            'status' => 'scheduled',
            'pickup_date' => now()->addDays(3)->toDateString(),
            'quantity' => 25,
        ], $overrides));
    }
}
