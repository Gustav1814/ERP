<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const NEW_PERMISSIONS = [
        'serialization.view',
        'inhouse.view',
    ];

    private const ROLES_TO_GRANT = ['Super Admin', 'Admin'];

    public function up(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $rolesTable = config('permission.table_names.roles');
        $pivotTable = config('permission.table_names.role_has_permissions');

        // Match the guard used by existing ERP permissions/roles (sanctum or web).
        $guard = (string) (
            DB::table($permissionsTable)->where('name', 'orders.view')->value('guard_name')
            ?? DB::table($rolesTable)->where('name', 'Admin')->value('guard_name')
            ?? 'sanctum'
        );

        $now = now();
        $permissionIds = [];

        foreach (self::NEW_PERMISSIONS as $name) {
            $row = DB::table($permissionsTable)
                ->where('name', $name)
                ->where('guard_name', $guard)
                ->first();

            if ($row) {
                $permissionIds[] = (int) $row->id;
                continue;
            }

            $permissionIds[] = (int) DB::table($permissionsTable)->insertGetId([
                'name' => $name,
                'guard_name' => $guard,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        foreach (self::ROLES_TO_GRANT as $roleName) {
            $role = DB::table($rolesTable)->where('name', $roleName)->first();
            if (! $role) {
                continue;
            }

            foreach ($permissionIds as $permissionId) {
                $attached = DB::table($pivotTable)
                    ->where('role_id', $role->id)
                    ->where('permission_id', $permissionId)
                    ->exists();

                if (! $attached) {
                    DB::table($pivotTable)->insert([
                        'permission_id' => $permissionId,
                        'role_id' => $role->id,
                    ]);
                }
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

        $permissionIds = DB::table($permissionsTable)
            ->whereIn('name', self::NEW_PERMISSIONS)
            ->pluck('id');

        if ($permissionIds->isNotEmpty()) {
            DB::table($pivotTable)->whereIn('permission_id', $permissionIds)->delete();
            DB::table($permissionsTable)->whereIn('id', $permissionIds)->delete();
        }

        $registrar->forgetCachedPermissions();
    }
};
