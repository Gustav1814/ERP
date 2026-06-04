<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const PERMISSION = 'reporting.view';

    public function up(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $rolesTable = config('permission.table_names.roles');
        $pivotTable = config('permission.table_names.role_has_permissions');

        $guard = (string) (
            DB::table($permissionsTable)->where('name', 'companies.view')->value('guard_name')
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

        $companiesViewId = DB::table($permissionsTable)
            ->where('name', 'companies.view')
            ->where('guard_name', $guard)
            ->value('id');
        $ordersViewId = DB::table($permissionsTable)
            ->where('name', 'orders.view')
            ->where('guard_name', $guard)
            ->value('id');

        if ($companiesViewId && $ordersViewId) {
            $roleIds = DB::table($pivotTable)
                ->where('permission_id', $companiesViewId)
                ->pluck('role_id')
                ->intersect(
                    DB::table($pivotTable)->where('permission_id', $ordersViewId)->pluck('role_id'),
                );

            foreach ($roleIds as $roleId) {
                DB::table($pivotTable)->insertOrIgnore([
                    'permission_id' => $permissionId,
                    'role_id' => $roleId,
                ]);
            }
        }

        foreach (['Super Admin', 'Admin'] as $roleName) {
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
