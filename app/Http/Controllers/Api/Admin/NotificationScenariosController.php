<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\NotificationScenario;
use App\Services\Notifications\ErpNotificationDispatcher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;

class NotificationScenariosController extends Controller
{
    public function index(): JsonResponse
    {
        $scenarios = NotificationScenario::query()
            ->with('roles:id,name')
            ->orderByDesc('is_system')
            ->orderBy('name')
            ->get()
            ->map(fn (NotificationScenario $scenario) => $this->scenarioPayload($scenario));

        $roles = Role::query()->orderBy('name')->pluck('name')->values();

        return response()->json([
            'status' => 'ok',
            'data' => [
                'scenarios' => $scenarios,
                'roles' => $roles,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:190'],
            'title_template' => ['required', 'string', 'max:255'],
            'body_template' => ['required', 'string', 'max:2000'],
            'role_names' => ['nullable', 'array'],
            'role_names.*' => ['string', 'max:120'],
            'notify_admin' => ['nullable', 'boolean'],
            'is_enabled' => ['nullable', 'boolean'],
        ]);

        $slug = 'custom_'.Str::lower(Str::random(12));
        while (NotificationScenario::query()->where('slug', $slug)->exists()) {
            $slug = 'custom_'.Str::lower(Str::random(12));
        }

        $scenario = NotificationScenario::query()->create([
            'slug' => $slug,
            'name' => $data['name'],
            'title_template' => $data['title_template'],
            'body_template' => $data['body_template'],
            'trigger_type' => 'manual',
            'is_system' => false,
            'is_enabled' => (bool) ($data['is_enabled'] ?? true),
            'notify_admin' => (bool) ($data['notify_admin'] ?? true),
        ]);

        $this->syncRoles($scenario, (array) ($data['role_names'] ?? []));

        return response()->json([
            'status' => 'ok',
            'data' => $this->scenarioPayload($scenario->fresh('roles')),
        ], 201);
    }

    public function update(Request $request, NotificationScenario $notificationScenario): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:190'],
            'title_template' => ['sometimes', 'string', 'max:255'],
            'body_template' => ['sometimes', 'string', 'max:2000'],
            'role_names' => ['sometimes', 'array'],
            'role_names.*' => ['string', 'max:120'],
            'notify_admin' => ['sometimes', 'boolean'],
            'is_enabled' => ['sometimes', 'boolean'],
        ]);

        $notificationScenario->fill(collect($data)->only([
            'name',
            'title_template',
            'body_template',
            'notify_admin',
            'is_enabled',
        ])->all());
        $notificationScenario->save();

        if (array_key_exists('role_names', $data)) {
            $this->syncRoles($notificationScenario, (array) $data['role_names']);
        }

        return response()->json([
            'status' => 'ok',
            'data' => $this->scenarioPayload($notificationScenario->fresh('roles')),
        ]);
    }

    public function destroy(NotificationScenario $notificationScenario): JsonResponse
    {
        if ($notificationScenario->is_system) {
            return response()->json([
                'status' => 'error',
                'message' => 'System notification scenarios cannot be deleted.',
            ], 422);
        }

        $notificationScenario->delete();

        return response()->json(['status' => 'ok']);
    }

    public function send(Request $request, NotificationScenario $notificationScenario, ErpNotificationDispatcher $dispatcher): JsonResponse
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'body' => ['nullable', 'string', 'max:2000'],
            'context' => ['nullable', 'array'],
        ]);

        $sent = $dispatcher->dispatchManual(
            $notificationScenario,
            (array) ($data['context'] ?? []),
            isset($data['title']) ? (string) $data['title'] : null,
            isset($data['body']) ? (string) $data['body'] : null,
        );

        return response()->json([
            'status' => 'ok',
            'data' => ['sent' => $sent],
        ]);
    }

    public function sendDirect(Request $request, ErpNotificationDispatcher $dispatcher): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:2000'],
            'role_names' => ['nullable', 'array'],
            'role_names.*' => ['string', 'max:120'],
            'notify_admin' => ['nullable', 'boolean'],
            'name' => ['nullable', 'string', 'max:190'],
        ]);

        $roleNames = array_values(array_unique(array_filter(array_map('trim', (array) ($data['role_names'] ?? [])))));
        $notifyAdmin = (bool) ($data['notify_admin'] ?? true);

        if ($roleNames === [] && ! $notifyAdmin) {
            return response()->json([
                'status' => 'error',
                'message' => 'Select at least one role or enable Notify Admin.',
            ], 422);
        }

        $context = [];
        $name = trim((string) ($data['name'] ?? ''));
        if ($name !== '') {
            $context['notification_name'] = $name;
        }

        $sent = $dispatcher->dispatchDirect(
            (string) $data['title'],
            (string) $data['body'],
            $roleNames,
            $notifyAdmin,
            $context,
        );

        return response()->json([
            'status' => 'ok',
            'data' => ['sent' => $sent],
        ]);
    }

    /** @param  list<string>  $roleNames */
    private function syncRoles(NotificationScenario $scenario, array $roleNames): void
    {
        $roleIds = Role::query()
            ->whereIn('name', array_values(array_unique(array_filter(array_map('trim', $roleNames)))))
            ->pluck('id')
            ->all();

        $scenario->roles()->sync($roleIds);
    }

  /** @return array<string, mixed> */
    private function scenarioPayload(NotificationScenario $scenario): array
    {
        return [
            'id' => $scenario->id,
            'slug' => $scenario->slug,
            'name' => $scenario->name,
            'title_template' => $scenario->title_template,
            'body_template' => $scenario->body_template,
            'trigger_type' => $scenario->trigger_type,
            'sla_track' => $scenario->sla_track,
            'sla_status' => $scenario->sla_status,
            'sla_business_days' => $scenario->sla_business_days,
            'is_system' => $scenario->is_system,
            'is_enabled' => $scenario->is_enabled,
            'notify_admin' => $scenario->notify_admin,
            'role_names' => $scenario->roles->pluck('name')->values()->all(),
        ];
    }
}
