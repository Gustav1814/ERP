<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const PERMISSION = 'orders.detail.marketplace.edit';

    /** Seed from existing summary-table editors so current access remains intact. */
    private const COPY_FROM = 'orders.detail.summary_table.edit';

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

        foreach (self::ROLES_TO_GRANT as $roleName) {
            $this->attachPermissionToRole($rolesTable, $pivotTable, $roleName, (int) $permissionId);
        }

        $copyPermissionId = DB::table($permissionsTable)
            ->where('name', self::COPY_FROM)
            ->where('guard_name', $guard)
            ->value('id');

        if ($copyPermissionId) {
            $roleIds = DB::table($pivotTable)
                ->where('permission_id', $copyPermissionId)
                ->pluck('role_id');

            foreach ($roleIds as $roleId) {
                $exists = DB::table($pivotTable)
                    ->where('permission_id', $permissionId)
                    ->where('role_id', $roleId)
                    ->exists();
                if (! $exists) {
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

        $permissionIds = DB::table($permissionsTable)
            ->where('name', self::PERMISSION)
            ->pluck('id');

        if ($permissionIds->isNotEmpty()) {
            DB::table($pivotTable)->whereIn('permission_id', $permissionIds)->delete();
            DB::table($permissionsTable)->whereIn('id', $permissionIds)->delete();
        }

        $registrar->forgetCachedPermissions();
    }

    private function attachPermissionToRole(string $rolesTable, string $pivotTable, string $roleName, int $permissionId): void
    {
        $roleId = DB::table($rolesTable)->where('name', $roleName)->value('id');
        if (! $roleId) {
            return;
        }

        $exists = DB::table($pivotTable)
            ->where('permission_id', $permissionId)
            ->where('role_id', $roleId)
            ->exists();

        if (! $exists) {
            DB::table($pivotTable)->insert([
                'permission_id' => $permissionId,
                'role_id' => $roleId,
            ]);
        }
    }
};
