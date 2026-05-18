<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const NEW_PERMISSIONS = [
        'serialization.view',
        'inhouse.view',
    ];

    public function up(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (self::NEW_PERMISSIONS as $name) {
            Permission::query()->where('name', $name)->update(['guard_name' => 'sanctum']);
            Permission::query()->firstOrCreate(['name' => $name, 'guard_name' => 'sanctum']);
        }

        foreach (['Super Admin', 'Admin'] as $roleName) {
            $role = Role::query()
                ->where('name', $roleName)
                ->where('guard_name', 'sanctum')
                ->first();
            if ($role) {
                $role->givePermissionTo(self::NEW_PERMISSIONS);
            }
        }
    }

    public function down(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (['Super Admin', 'Admin'] as $roleName) {
            $role = Role::query()
                ->where('name', $roleName)
                ->where('guard_name', 'sanctum')
                ->first();
            if ($role) {
                $role->revokePermissionTo(self::NEW_PERMISSIONS);
            }
        }

        Permission::query()
            ->where('guard_name', 'sanctum')
            ->whereIn('name', self::NEW_PERMISSIONS)
            ->delete();
    }
};
