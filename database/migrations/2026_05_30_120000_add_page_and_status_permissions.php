<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /** Per-leaf view + update-status permissions for every sidebar page, plus marketplace view. */
    private const PERMISSIONS = [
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

        foreach (self::PERMISSIONS as $name) {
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
            ->whereIn('name', self::PERMISSIONS)
            ->pluck('id');

        if ($permissionIds->isNotEmpty()) {
            DB::table($pivotTable)->whereIn('permission_id', $permissionIds)->delete();
            DB::table($permissionsTable)->whereIn('id', $permissionIds)->delete();
        }

        $registrar->forgetCachedPermissions();
    }
};
