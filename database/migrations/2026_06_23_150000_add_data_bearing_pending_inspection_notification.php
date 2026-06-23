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

        $slug = 'data_bearing_pending_inspection';
        if (DB::table('notification_scenarios')->where('slug', $slug)->exists()) {
            return;
        }

        $now = now();
        $scenarioId = DB::table('notification_scenarios')->insertGetId([
            'slug' => $slug,
            'name' => 'Data Bearing — Pending Inspection (5 business days)',
            'title_template' => 'Pending Inspection',
            'body_template' => 'Data-bearing device {order_id} on order {source_order_id} has no Next Step after {days} business days.',
            'trigger_type' => 'summary_next_step_sla',
            'sla_track' => null,
            'sla_status' => null,
            'sla_business_days' => 5,
            'is_system' => true,
            'is_enabled' => true,
            'notify_admin' => true,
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

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        if (! Schema::hasTable('notification_scenarios')) {
            return;
        }

        $scenarioId = DB::table('notification_scenarios')
            ->where('slug', 'data_bearing_pending_inspection')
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
