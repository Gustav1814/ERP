<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('notification_scenarios')) {
            return;
        }

        $slug = 'new_erp_order_added';
        if (! DB::table('notification_scenarios')->where('slug', $slug)->exists()) {
            $now = now();
            $scenarioId = DB::table('notification_scenarios')->insertGetId([
                'slug' => $slug,
                'name' => 'New ERP Order Added',
                'title_template' => 'New Order Added',
                'body_template' => 'Order {source_order_id} was added to ERP.',
                'trigger_type' => 'event',
                'sla_track' => null,
                'sla_status' => null,
                'sla_business_days' => null,
                'is_system' => true,
                'is_enabled' => true,
                'notify_admin' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            foreach (['Dock Staff', 'ITAD'] as $roleName) {
                $roleId = Role::query()->where('name', $roleName)->value('id');
                if (! $roleId) {
                    continue;
                }
                DB::table('notification_scenario_roles')->insert([
                    'notification_scenario_id' => $scenarioId,
                    'role_id' => $roleId,
                ]);
            }
        }

        DB::table('notification_scenarios')
            ->where('slug', 'new_pickup_added')
            ->update([
                'is_enabled' => false,
                'updated_at' => now(),
            ]);

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        if (! Schema::hasTable('notification_scenarios')) {
            return;
        }

        DB::table('notification_scenarios')
            ->where('slug', 'new_pickup_added')
            ->update([
                'is_enabled' => true,
                'updated_at' => now(),
            ]);

        $scenarioId = DB::table('notification_scenarios')
            ->where('slug', 'new_erp_order_added')
            ->value('id');

        if (! $scenarioId) {
            return;
        }

        if (Schema::hasTable('notification_scenario_roles')) {
            DB::table('notification_scenario_roles')
                ->where('notification_scenario_id', $scenarioId)
                ->delete();
        }

        DB::table('notification_scenarios')->where('id', $scenarioId)->delete();

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
