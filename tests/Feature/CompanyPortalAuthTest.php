<?php

namespace Tests\Feature;

use App\Models\Crm\Company;
use App\Models\Crm\CompanyUser;
use App\Models\Crm\ErpOrder;
use Illuminate\Support\Facades\Hash;

class CompanyPortalAuthTest extends CompanyPortalTestCase
{
    public function test_portal_user_can_login_and_fetch_me(): void
    {
        $user = $this->createPortalUser();

        $login = $this->postJson('/api/v1/company-portal/auth/login', [
            'email' => 'jane@acme.test',
            'password' => 'portal-pass-123',
        ]);

        $login->assertOk()
            ->assertJsonPath('data.email', 'jane@acme.test')
            ->assertJsonStructure(['token', 'data' => ['company' => ['id', 'name']]]);

        $token = (string) $login->json('token');

        $this->withToken($token)
            ->getJson('/api/v1/company-portal/auth/me')
            ->assertOk()
            ->assertJsonPath('data.company.name', 'Acme Recycling');
    }

    public function test_disabled_portal_user_cannot_login(): void
    {
        $this->createPortalUser(['portal_enabled' => false]);

        $this->postJson('/api/v1/company-portal/auth/login', [
            'email' => 'jane@acme.test',
            'password' => 'portal-pass-123',
        ])->assertUnauthorized();
    }

    public function test_admin_token_cannot_access_portal_routes(): void
    {
        $admin = \App\Models\User::factory()->create();
        $token = $admin->createToken('erp-login')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/company-portal/dashboard')
            ->assertUnauthorized();
    }

    public function test_portal_user_can_logout(): void
    {
        $user = $this->createPortalUser();
        $token = $this->portalToken($user);

        $this->withToken($token)
            ->postJson('/api/v1/company-portal/auth/logout')
            ->assertOk();
    }
}
