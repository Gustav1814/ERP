<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const PERMISSION = 'orders.upload_pickup_photos';

    public function up(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $rolesTable = config('permission.table_names.roles');
        $pivotTable = config('permission.table_names.role_has_permissions');

        $guard = (string) (
            DB::table($permissionsTable)->where('name', 'orders.upload_certificates')->value('guard_name')
            ?? DB::table($permissionsTable)->where('name', 'orders.view')->value('guard_name')
            ?? DB::table($rolesTable)->where('name', 'Admin')->value('guard_name')
            ?? 'sanctum'
        );

        $permissionId = DB::table($permissionsTable)
            ->where('name', self::PERMISSION)
            ->where('guard_name', $guard)
            ->value('id');

        if (! $permissionId) {
            $permissionId = DB::table($permissionsTable)->insertGetId([
                'name' => self::PERMISSION,
                'guard_name' => $guard,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        foreach (['Super Admin', 'Admin', 'Dock Staff'] as $roleName) {
            $roleId = DB::table($rolesTable)->where('name', $roleName)->value('id');
            if ($roleId) {
                DB::table($pivotTable)->insertOrIgnore([
                    'permission_id' => $permissionId,
                    'role_id' => $roleId,
                ]);
            }
        }

        $registrar->forgetCachedPermissions();
    }

    public function down(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $pivotTable = config('permission.table_names.role_has_permissions');
        $permissionIds = DB::table($permissionsTable)->where('name', self::PERMISSION)->pluck('id');

        if ($permissionIds->isNotEmpty()) {
            DB::table($pivotTable)->whereIn('permission_id', $permissionIds)->delete();
            DB::table($permissionsTable)->whereIn('id', $permissionIds)->delete();
        }

        $registrar->forgetCachedPermissions();
    }
};
