<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    /** @var list<array{slug: string, name: string, title: string, body: string, trigger_type: string, sla_track?: string, sla_status?: string, sla_business_days?: int, roles: list<string>}> */
    private const SYSTEM_SCENARIOS = [
        [
            'slug' => 'return_added',
            'name' => 'Return Added',
            'title' => 'New Return Added',
            'body' => 'Return recorded for order {source_order_id}.',
            'trigger_type' => 'event',
            'roles' => ['ITAD', 'Marketplace'],
        ],
        [
            'slug' => 'new_pickup_added',
            'name' => 'New Pickup Added',
            'title' => 'New Pickup Added',
            'body' => 'New pickup order {source_order_id} was added.',
            'trigger_type' => 'event',
            'roles' => ['Dock Staff'],
        ],
        [
            'slug' => 'sorting_complete_serialization',
            'name' => 'Sorting Complete — Move to Serialization',
            'title' => 'Sorting Complete — Move to Serialization',
            'body' => 'Order {source_order_id} is ready for ITAD serialization.',
            'trigger_type' => 'event',
            'roles' => ['ITAD'],
        ],
        [
            'slug' => 'dock_sorting_pending_sla',
            'name' => 'Dock — Sorting Pending (5 business days)',
            'title' => 'Sorting Pending Alert',
            'body' => 'Order {source_order_id} has been in Sorting Pending for {days} business days.',
            'trigger_type' => 'sla',
            'sla_track' => 'serialization',
            'sla_status' => 'serialization_pending',
            'sla_business_days' => 5,
            'roles' => ['Dock Staff'],
        ],
        [
            'slug' => 'dock_sorting_in_progress_sla',
            'name' => 'Dock — Sorting In Progress (5 business days)',
            'title' => 'Sorting In Progress Alert',
            'body' => 'Order {source_order_id} has been in Sorting In Progress for {days} business days.',
            'trigger_type' => 'sla',
            'sla_track' => 'serialization',
            'sla_status' => 'serialization_in_progress',
            'sla_business_days' => 5,
            'roles' => ['Dock Staff'],
        ],
        [
            'slug' => 'itad_serialization_pending_sla',
            'name' => 'ITAD — Serialization Pending (5 business days)',
            'title' => 'ITAD Serialization Pending Alert',
            'body' => 'Order {source_order_id} has been in ITAD Serialization Pending for {days} business days.',
            'trigger_type' => 'sla',
            'sla_track' => 'itad_serialization',
            'sla_status' => 'itad_serialization_pending',
            'sla_business_days' => 5,
            'roles' => ['ITAD'],
        ],
        [
            'slug' => 'itad_serialization_in_progress_sla',
            'name' => 'ITAD — Serialization In Progress (5 business days)',
            'title' => 'ITAD Serialization In Progress Alert',
            'body' => 'Order {source_order_id} has been in ITAD Serialization In Progress for {days} business days.',
            'trigger_type' => 'sla',
            'sla_track' => 'itad_serialization',
            'sla_status' => 'itad_serialization_in_progress',
            'sla_business_days' => 5,
            'roles' => ['ITAD'],
        ],
    ];

    public function up(): void
    {
        Schema::create('notification_scenarios', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 120)->unique();
            $table->string('name', 190);
            $table->string('title_template', 255);
            $table->text('body_template');
            $table->string('trigger_type', 32)->default('event');
            $table->string('sla_track', 64)->nullable();
            $table->string('sla_status', 64)->nullable();
            $table->unsignedSmallInteger('sla_business_days')->nullable();
            $table->boolean('is_system')->default(false);
            $table->boolean('is_enabled')->default(true);
            $table->boolean('notify_admin')->default(true);
            $table->timestamps();
        });

        Schema::create('notification_scenario_roles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('notification_scenario_id')->constrained('notification_scenarios')->cascadeOnDelete();
            $table->unsignedBigInteger('role_id');
            $table->unique(['notification_scenario_id', 'role_id'], 'notification_scenario_roles_unique');
            $table->index('role_id');
        });

        Schema::create('notification_dispatches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('notification_scenario_id')->nullable()->constrained('notification_scenarios')->nullOnDelete();
            $table->string('dedupe_key', 255)->unique();
            $table->string('title', 255);
            $table->text('body');
            $table->unsignedInteger('recipient_count')->default(0);
            $table->json('metadata')->nullable();
            $table->timestamp('sent_at');
            $table->index('sent_at');
        });

        $now = now();
        foreach (self::SYSTEM_SCENARIOS as $scenario) {
            $scenarioId = DB::table('notification_scenarios')->insertGetId([
                'slug' => $scenario['slug'],
                'name' => $scenario['name'],
                'title_template' => $scenario['title'],
                'body_template' => $scenario['body'],
                'trigger_type' => $scenario['trigger_type'],
                'sla_track' => $scenario['sla_track'] ?? null,
                'sla_status' => $scenario['sla_status'] ?? null,
                'sla_business_days' => $scenario['sla_business_days'] ?? null,
                'is_system' => true,
                'is_enabled' => true,
                'notify_admin' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            foreach ($scenario['roles'] as $roleName) {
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

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_dispatches');
        Schema::dropIfExists('notification_scenario_roles');
        Schema::dropIfExists('notification_scenarios');
    }
};
