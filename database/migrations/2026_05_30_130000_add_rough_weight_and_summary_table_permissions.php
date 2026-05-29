<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /** Replaces generic sorting/summary order-detail permissions with explicit section names. */
    private const NEW_PERMISSIONS = [
        'orders.detail.rough_weight.view',
        'orders.detail.rough_weight.edit',
        'orders.detail.summary_table.view',
        'orders.detail.summary_table.edit',
    ];

    /** Copy role assignments from legacy permission names when present. */
    private const LEGACY_MAP = [
        'orders.detail.rough_weight.view' => 'orders.detail.sorting.view',
        'orders.detail.rough_weight.edit' => 'orders.detail.sorting.edit',
        'orders.detail.summary_table.view' => 'orders.detail.summary.view',
        'orders.detail.summary_table.edit' => 'orders.detail.summary.edit',
    ];

    private const ROLES_TO_GRANT = ['Super Admin', 'Admin'];

    /** Dedicated roles for operators who only work one sorting subsection. */
    private const ROUGH_WEIGHT_ROLE = 'Rough Weight';

    private const SUMMARY_TABLE_ROLE = 'Summary Table';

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
        $newPermissionIds = [];

        foreach (self::NEW_PERMISSIONS as $name) {
            $permissionId = DB::table($permissionsTable)
                ->where('name', $name)
                ->where('guard_name', $guard)
                ->value('id');

            if (! $permissionId) {
                $permissionId = DB::table($permissionsTable)->insertGetId([
                    'name' => $name,
                    'guard_name' => $guard,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $newPermissionIds[$name] = (int) $permissionId;

            foreach (self::ROLES_TO_GRANT as $roleName) {
                $this->attachPermissionToRole($rolesTable, $pivotTable, $roleName, (int) $permissionId);
            }
        }

        foreach (self::LEGACY_MAP as $newName => $legacyName) {
            $legacyId = DB::table($permissionsTable)
                ->where('name', $legacyName)
                ->where('guard_name', $guard)
                ->value('id');
            if (! $legacyId) {
                continue;
            }

            $roleIds = DB::table($pivotTable)
                ->where('permission_id', $legacyId)
                ->pluck('role_id');

            foreach ($roleIds as $roleId) {
                $attached = DB::table($pivotTable)
                    ->where('role_id', $roleId)
                    ->where('permission_id', $newPermissionIds[$newName])
                    ->exists();
                if (! $attached) {
                    DB::table($pivotTable)->insert([
                        'permission_id' => $newPermissionIds[$newName],
                        'role_id' => $roleId,
                    ]);
                }
            }
        }

        $this->ensureRole($rolesTable, $pivotTable, $permissionsTable, $guard, self::ROUGH_WEIGHT_ROLE, [
            'orders.view',
            'orders.detail.services.view',
            'orders.detail.rough_weight.view',
            'orders.detail.rough_weight.edit',
        ]);

        $this->ensureRole($rolesTable, $pivotTable, $permissionsTable, $guard, self::SUMMARY_TABLE_ROLE, [
            'orders.view',
            'orders.detail.services.view',
            'orders.detail.rough_weight.view',
            'orders.detail.summary_table.view',
            'orders.detail.summary_table.edit',
        ]);

        $registrar->forgetCachedPermissions();
    }

    public function down(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $rolesTable = config('permission.table_names.roles');
        $pivotTable = config('permission.table_names.role_has_permissions');

        foreach ([self::ROUGH_WEIGHT_ROLE, self::SUMMARY_TABLE_ROLE] as $roleName) {
            $roleId = DB::table($rolesTable)->where('name', $roleName)->value('id');
            if ($roleId) {
                DB::table($pivotTable)->where('role_id', $roleId)->delete();
                DB::table($rolesTable)->where('id', $roleId)->delete();
            }
        }

        $permissionIds = DB::table($permissionsTable)
            ->whereIn('name', self::NEW_PERMISSIONS)
            ->pluck('id');

        if ($permissionIds->isNotEmpty()) {
            DB::table($pivotTable)->whereIn('permission_id', $permissionIds)->delete();
            DB::table($permissionsTable)->whereIn('id', $permissionIds)->delete();
        }

        $registrar->forgetCachedPermissions();
    }

    private function attachPermissionToRole(string $rolesTable, string $pivotTable, string $roleName, int $permissionId): void
    {
        $role = DB::table($rolesTable)->where('name', $roleName)->first();
        if (! $role) {
            return;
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

    /** @param list<string> $permissionNames */
    private function ensureRole(
        string $rolesTable,
        string $pivotTable,
        string $permissionsTable,
        string $guard,
        string $roleName,
        array $permissionNames,
    ): void {
        $role = DB::table($rolesTable)->where('name', $roleName)->first();
        if (! $role) {
            $roleId = DB::table($rolesTable)->insertGetId([
                'name' => $roleName,
                'guard_name' => $guard,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } else {
            $roleId = (int) $role->id;
        }

        foreach ($permissionNames as $name) {
            $permissionId = DB::table($permissionsTable)
                ->where('name', $name)
                ->where('guard_name', $guard)
                ->value('id');
            if (! $permissionId) {
                continue;
            }
            $this->attachPermissionToRole($rolesTable, $pivotTable, $roleName, (int) $permissionId);
        }
    }
};
