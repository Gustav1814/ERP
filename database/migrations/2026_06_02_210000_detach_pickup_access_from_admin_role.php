<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $rolesTable = config('permission.table_names.roles');
        $pivotTable = config('permission.table_names.role_has_permissions');

        $pickupPermissionId = DB::table($permissionsTable)
            ->where('name', 'pickup.access')
            ->value('id');

        if (! $pickupPermissionId) {
            return;
        }

        $adminRoleId = DB::table($rolesTable)->where('name', 'Admin')->value('id');
        if ($adminRoleId) {
            DB::table($pivotTable)
                ->where('role_id', $adminRoleId)
                ->where('permission_id', $pickupPermissionId)
                ->delete();
        }

        $registrar->forgetCachedPermissions();
    }

    public function down(): void
    {
        // No-op: pickup.access may be intentionally excluded from Admin.
    }
};
