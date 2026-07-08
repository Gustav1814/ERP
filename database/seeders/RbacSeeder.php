<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RbacSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $permissions = [
            'dashboard.view',
            'reporting.view',
            'reporting.edit',
            'ai_reporting.view',
            'companies.view',
            'companies.edit',
            'orders.view',
            'orders.create',
            'orders.edit',
            'orders.upload_certificates',
            'orders.upload_pickup_photos',
            'orders.detail.contact.view',
            'orders.detail.contact.edit',
            'orders.detail.pickup.view',
            'orders.detail.pickup.edit',
            'orders.detail.status.view',
            'orders.detail.status.edit',
            'orders.detail.inbound.view',
            'orders.detail.inbound.edit',
            'orders.detail.services.view',
            'orders.detail.services.edit',
            'orders.detail.certificates.view',
            'orders.detail.certificates.edit',
            'orders.detail.itad.view',
            'orders.detail.itad.edit',
            'orders.detail.rough_weight.view',
            'orders.detail.rough_weight.edit',
            'orders.detail.summary_table.view',
            'orders.detail.summary_table.edit',
            'orders.detail.marketplace.edit',
            'orders.detail.sorting.view',
            'orders.detail.sorting.edit',
            'orders.detail.summary.view',
            'orders.detail.summary.edit',
            'serialization.view',
            'inbound.view',
            'inhouse.view',
            'inbound.dock_received.view',
            'inbound.dock_received.update',
            'inbound.pending.view',
            'inbound.pending.update',
            'inbound.sorting_in_progress.view',
            'inbound.sorting_in_progress.update',
            'inbound.sorting_complete.view',
            'inbound.sorting_complete.update',
            'itad.serialization.view',
            'itad.serialization.update',
            'itad.data_wipe.view',
            'itad.data_wipe.update',
            'itad.physical_destruction.view',
            'itad.physical_destruction.update',
            'itad.buyback.view',
            'itad.buyback.update',
            'marketplace.view',
            'settings.view',
            'settings.manage',
            'users.manage',
            'roles.manage',
            'auditlogs.view',
            'pickup.access',
        ];

        foreach ($permissions as $name) {
            Permission::query()->where('name', $name)->update(['guard_name' => 'sanctum']);
            Permission::query()->firstOrCreate(['name' => $name, 'guard_name' => 'sanctum']);
        }

        Role::query()->whereIn('name', ['Super Admin', 'Admin', 'Staff'])->update(['guard_name' => 'sanctum']);

        $superAdmin = Role::query()->firstOrCreate(['name' => 'Super Admin', 'guard_name' => 'sanctum']);
        // Super Admin always receives every sanctum permission (including any added later).
        $superAdmin->syncPermissions(Permission::query()->where('guard_name', 'sanctum')->get());

        $admin = Role::query()->firstOrCreate(['name' => 'Admin', 'guard_name' => 'sanctum']);
        $adminPermissionNames = array_values(array_filter(
            $permissions,
            static fn (string $name) => $name !== 'pickup.access',
        ));
        $admin->syncPermissions(Permission::query()->whereIn('name', $adminPermissionNames)->get());

        $staff = Role::query()->firstOrCreate(['name' => 'Staff', 'guard_name' => 'sanctum']);
        $staff->syncPermissions(Permission::query()->whereIn('name', [
            'dashboard.view',
            'reporting.view',
            'companies.view',
            'orders.view',
        ])->get());

        $roughWeight = Role::query()->firstOrCreate(['name' => 'Rough Weight', 'guard_name' => 'sanctum']);
        $roughWeight->syncPermissions(Permission::query()->whereIn('name', [
            'orders.view',
            'orders.detail.services.view',
            'orders.detail.rough_weight.view',
            'orders.detail.rough_weight.edit',
        ])->get());

        $summaryTable = Role::query()->firstOrCreate(['name' => 'Summary Table', 'guard_name' => 'sanctum']);
        $summaryTable->syncPermissions(Permission::query()->whereIn('name', [
            'orders.view',
            'orders.detail.services.view',
            'orders.detail.rough_weight.view',
            'orders.detail.summary_table.view',
            'orders.detail.summary_table.edit',
            'orders.detail.marketplace.edit',
        ])->get());

        $seedEmail = strtolower((string) (env('ERP_SUPERADMIN_EMAIL') ?: 'shah@mobiwhiz.com'));
        $seedPassword = (string) (env('ERP_SUPERADMIN_PASSWORD') ?: 'ChangeMe123!');

        $user = User::query()->whereRaw('LOWER(email) = ?', [$seedEmail])->first();
        if (! $user) {
            $user = User::query()->create([
                'name' => 'Super Admin',
                'email' => $seedEmail,
                'password' => Hash::make($seedPassword),
                'must_change_password' => true,
            ]);
        }

        $user->syncRoles([$superAdmin]);

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
