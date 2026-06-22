<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    private const VIEW_PERMISSION = 'orders.detail.contact.view';

    /** Grant view to roles that already imply contact access. */
    private const IMPLYING_PERMISSIONS = [
        'orders.detail.contact.edit',
        'orders.edit',
        'companies.edit',
    ];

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
        $viewPermissionId = DB::table($permissionsTable)
            ->where('name', self::VIEW_PERMISSION)
            ->where('guard_name', $guard)
            ->value('id');

        if (! $viewPermissionId) {
            $viewPermissionId = DB::table($permissionsTable)->insertGetId([
                'name' => self::VIEW_PERMISSION,
                'guard_name' => $guard,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $viewPermissionId = (int) $viewPermissionId;

        foreach (self::ROLES_TO_GRANT as $roleName) {
            $this->attachPermissionToRole($rolesTable, $pivotTable, $roleName, $viewPermissionId);
        }

        foreach (self::IMPLYING_PERMISSIONS as $implyingName) {
            $implyingId = DB::table($permissionsTable)
                ->where('name', $implyingName)
                ->where('guard_name', $guard)
                ->value('id');
            if (! $implyingId) {
                continue;
            }

            $roleIds = DB::table($pivotTable)
                ->where('permission_id', $implyingId)
                ->pluck('role_id');

            foreach ($roleIds as $roleId) {
                DB::table($pivotTable)->insertOrIgnore([
                    'permission_id' => $viewPermissionId,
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

        $permissionId = DB::table($permissionsTable)
            ->where('name', self::VIEW_PERMISSION)
            ->value('id');

        if ($permissionId) {
            DB::table($pivotTable)->where('permission_id', $permissionId)->delete();
            DB::table($permissionsTable)->where('id', $permissionId)->delete();
        }

        $registrar->forgetCachedPermissions();
    }

    private function attachPermissionToRole(string $rolesTable, string $pivotTable, string $roleName, int $permissionId): void
    {
        $roleId = DB::table($rolesTable)->where('name', $roleName)->value('id');
        if (! $roleId) {
            return;
        }

        DB::table($pivotTable)->insertOrIgnore([
            'permission_id' => $permissionId,
            'role_id' => $roleId,
        ]);
    }
};
