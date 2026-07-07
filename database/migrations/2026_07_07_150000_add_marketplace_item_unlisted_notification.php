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

        $slug = 'marketplace_item_unlisted';
        if (DB::table('notification_scenarios')->where('slug', $slug)->exists()) {
            return;
        }

        $now = now();
        $scenarioId = DB::table('notification_scenarios')->insertGetId([
            'slug' => $slug,
            'name' => 'Marketplace Item Unlisted',
            'title_template' => 'Item unlisted from marketplace',
            'body_template' => 'Order {source_order_id} line {order_id} was unlisted. Reason: {unlist_reason}',
            'trigger_type' => 'event',
            'sla_track' => null,
            'sla_status' => null,
            'sla_business_days' => null,
            'is_system' => true,
            'is_enabled' => true,
            'notify_admin' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        foreach (['Marketplace'] as $roleName) {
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
            ->where('slug', 'marketplace_item_unlisted')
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
