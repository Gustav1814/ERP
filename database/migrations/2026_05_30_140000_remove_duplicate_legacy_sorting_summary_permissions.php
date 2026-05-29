<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /** @var array<string, string> */
    private const LEGACY_TO_REPLACEMENT = [
        'orders.detail.sorting.view' => 'orders.detail.rough_weight.view',
        'orders.detail.sorting.edit' => 'orders.detail.rough_weight.edit',
        'orders.detail.summary.view' => 'orders.detail.summary_table.view',
        'orders.detail.summary.edit' => 'orders.detail.summary_table.edit',
    ];

    public function up(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $permissionsTable = config('permission.table_names.permissions');
        $pivotTable = config('permission.table_names.role_has_permissions');

        foreach (self::LEGACY_TO_REPLACEMENT as $legacyName => $replacementName) {
            $legacyId = DB::table($permissionsTable)->where('name', $legacyName)->value('id');
            $replacementId = DB::table($permissionsTable)->where('name', $replacementName)->value('id');
            if (! $legacyId || ! $replacementId) {
                continue;
            }

            $roleIdsWithReplacement = DB::table($pivotTable)
                ->where('permission_id', $replacementId)
                ->pluck('role_id');

            if ($roleIdsWithReplacement->isEmpty()) {
                continue;
            }

            DB::table($pivotTable)
                ->where('permission_id', $legacyId)
                ->whereIn('role_id', $roleIdsWithReplacement)
                ->delete();
        }

        $registrar->forgetCachedPermissions();
    }

    public function down(): void
    {
        // Legacy permissions may be re-attached manually if needed.
    }
};
