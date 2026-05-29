<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const PERMISSION = 'inhouse.view';

    private const ROLES_TO_GRANT = ['Super Admin', 'Admin'];

    public function up(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $rolesTable = config('permission.table_names.roles');
        $pivotTable = config('permission.table_names.role_has_permissions');

        $guard = (string) (
            DB::table($permissionsTable)->where('name', 'orders.view')->value('guard_name')
            ?? DB::table($rolesTable)->where('name', 'Admin')->value('guard_name')
            ?? 'sanctum'
        );

        $now = now();
        $permissionId = DB::table($permissionsTable)
            ->where('name', self::PERMISSION)
            ->where('guard_name', $guard)
            ->value('id');

        if (! $permissionId) {
            $permissionId = DB::table($permissionsTable)->insertGetId([
                'name' => self::PERMISSION,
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

        // Roles that already have inbound or serialization queue access should see ITAD service queues too.
        $peerPermissionIds = DB::table($permissionsTable)
            ->whereIn('name', ['inbound.view', 'serialization.view'])
            ->where('guard_name', $guard)
            ->pluck('id');

        if ($peerPermissionIds->isNotEmpty()) {
            $roleIds = DB::table($pivotTable)
                ->whereIn('permission_id', $peerPermissionIds)
                ->distinct()
                ->pluck('role_id');

            foreach ($roleIds as $roleId) {
                $attached = DB::table($pivotTable)
                    ->where('role_id', $roleId)
                    ->where('permission_id', $permissionId)
                    ->exists();

                if (! $attached) {
                    DB::table($pivotTable)->insert([
                        'permission_id' => $permissionId,
                        'role_id' => $roleId,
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

        $permissionId = DB::table($permissionsTable)->where('name', self::PERMISSION)->value('id');
        if ($permissionId) {
            DB::table($pivotTable)->where('permission_id', $permissionId)->delete();
            DB::table($permissionsTable)->where('id', $permissionId)->delete();
        }

        $registrar->forgetCachedPermissions();
    }
};
