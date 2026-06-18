<?php

namespace Tests\Feature;

use App\Models\Crm\Company;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Permission;

class CompanyPortalSettingsTest extends CompanyPortalTestCase
{
    public function test_settings_viewer_can_list_portal_users(): void
    {
        Permission::findOrCreate('settings.view', 'sanctum');
        $viewer = User::factory()->create();
        $viewer->givePermissionTo('settings.view');

        $this->createPortalUser(['name' => 'Searchable Jane', 'email' => 'searchable@acme.test']);

        $this->actingAs($viewer, 'sanctum')
            ->getJson('/api/v1/crm/settings/company-portal-users?search=searchable')
            ->assertOk()
            ->assertJsonPath('data.0.email', 'searchable@acme.test');
    }

    public function test_settings_manager_can_list_and_update_portal_users(): void
    {
        Permission::findOrCreate('settings.manage', 'sanctum');
        $admin = User::factory()->create();
        $admin->givePermissionTo('settings.manage');

        $user = $this->createPortalUser(['portal_enabled' => false, 'password' => null]);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/crm/settings/company-portal-users')
            ->assertOk()
            ->assertJsonPath('data.0.email', 'jane@acme.test')
            ->assertJsonPath('data.0.portal_enabled', false);

        $response = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/crm/settings/company-portal-users/{$user->id}", [
                'portal_enabled' => true,
                'generate_password' => true,
            ]);

        $response->assertOk()
            ->assertJsonPath('data.portal_enabled', true)
            ->assertJsonPath('data.has_portal_password', true)
            ->assertJsonStructure(['generated_password']);

        $user->refresh();
        $this->assertTrue($user->portal_enabled);
        $this->assertNotEmpty($user->password);
        $this->assertTrue(Hash::check((string) $response->json('generated_password'), (string) $user->password));
    }

    public function test_user_without_settings_manage_cannot_update_portal_users(): void
    {
        $admin = User::factory()->create();
        $portalUser = $this->createPortalUser();

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/crm/settings/company-portal-users/{$portalUser->id}", [
                'portal_enabled' => true,
            ])
            ->assertForbidden();
    }
}
