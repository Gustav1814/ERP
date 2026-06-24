<?php

namespace App\Services\Notifications;

use App\Models\NotificationDispatch;
use App\Models\NotificationScenario;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\Firebase\FirebaseMessagingService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class ErpNotificationDispatcher
{
    public function __construct(
        private readonly FirebaseMessagingService $firebaseMessaging,
        private readonly NotificationLinkResolver $linkResolver,
    ) {}

    /**
     * @param  array<string, scalar|null>  $context
     */
    public function dispatch(string $slug, array $context = [], ?string $dedupeKey = null): int
    {
        $scenario = NotificationScenario::query()
            ->with('roles')
            ->where('slug', $slug)
            ->where('is_enabled', true)
            ->first();

        if (! $scenario) {
            return 0;
        }

        if ($dedupeKey !== null && NotificationDispatch::query()->where('dedupe_key', $dedupeKey)->exists()) {
            return 0;
        }

        $title = $this->renderTemplate($scenario->title_template, $context);
        $body = $this->renderTemplate($scenario->body_template, $context);
        $users = $this->resolveRecipientUsers($scenario);
        $linkPath = $this->linkResolver->resolve($scenario->slug, $context);
        $linkUrl = $linkPath !== null ? $this->linkResolver->absoluteUrl($linkPath) : null;
        $data = $this->stringifyContext($context + [
            'scenario_slug' => $scenario->slug,
            'notification_title' => $title,
            'link_url' => $linkPath ?? '',
            'link' => $linkUrl ?? '',
        ]);

        $sent = $this->deliverToUsers($users, $scenario, $title, $body, $data, $context, $linkPath, $linkUrl);

        if ($dedupeKey !== null) {
            NotificationDispatch::query()->create([
                'notification_scenario_id' => $scenario->id,
                'dedupe_key' => $dedupeKey,
                'title' => $title,
                'body' => $body,
                'recipient_count' => $sent,
                'metadata' => $context,
                'sent_at' => now(),
            ]);
        }

        Log::info('erp.notification.dispatched', [
            'slug' => $slug,
            'recipients' => $users->count(),
            'sent' => $sent,
            'dedupe_key' => $dedupeKey,
        ]);

        return $sent;
    }

    /**
     * @param  array<string, scalar|null>  $context
     */
    public function dispatchManual(
        NotificationScenario $scenario,
        array $context = [],
        ?string $titleOverride = null,
        ?string $bodyOverride = null,
    ): int {
        if (! $scenario->is_enabled) {
            return 0;
        }

        $title = $titleOverride !== null && trim($titleOverride) !== ''
            ? $titleOverride
            : $this->renderTemplate($scenario->title_template, $context);
        $body = $bodyOverride !== null && trim($bodyOverride) !== ''
            ? $bodyOverride
            : $this->renderTemplate($scenario->body_template, $context);

        $scenario->loadMissing('roles');
        $users = $this->resolveRecipientUsers($scenario);
        $linkPath = $this->linkResolver->resolve($scenario->slug, $context);
        $linkUrl = $linkPath !== null ? $this->linkResolver->absoluteUrl($linkPath) : null;
        $data = $this->stringifyContext($context + [
            'scenario_slug' => $scenario->slug,
            'notification_title' => $title,
            'link_url' => $linkPath ?? '',
            'link' => $linkUrl ?? '',
        ]);

        $sent = $this->deliverToUsers($users, $scenario, $title, $body, $data, $context, $linkPath, $linkUrl);

        Log::info('erp.notification.manual_dispatched', [
            'slug' => $scenario->slug,
            'recipients' => $users->count(),
            'sent' => $sent,
        ]);

        return $sent;
    }

    /**
     * Send a one-off notification without creating a persisted scenario.
     *
     * @param  list<string>  $roleNames
     * @param  array<string, scalar|null>  $context
     */
    public function dispatchDirect(
        string $title,
        string $body,
        array $roleNames,
        bool $notifyAdmin = true,
        array $context = [],
    ): int {
        $title = trim($title);
        $body = trim($body);
        if ($title === '' || $body === '') {
            return 0;
        }

        $users = $this->resolveRecipientUsersByRoles($roleNames, $notifyAdmin);
        $data = $this->stringifyContext($context + [
            'scenario_slug' => 'direct',
            'notification_title' => $title,
        ]);

        $sent = $this->deliverDirectToUsers($users, $title, $body, $data, $context);

        Log::info('erp.notification.direct_dispatched', [
            'recipients' => $users->count(),
            'sent' => $sent,
        ]);

        return $sent;
    }

    /**
     * @param  list<string>  $roleNames
     * @return Collection<int, User>
     */
    private function resolveRecipientUsersByRoles(array $roleNames, bool $notifyAdmin): Collection
    {
        $roleNames = array_values(array_unique(array_filter(array_map('trim', $roleNames))));
        $users = collect();

        if ($roleNames !== []) {
            $users = User::query()
                ->whereHas('roles', fn ($query) => $query->whereIn('name', $roleNames))
                ->get();
        }

        if ($notifyAdmin) {
            $admins = User::query()
                ->whereHas('roles', fn ($query) => $query->whereIn('name', ['Admin', 'Super Admin']))
                ->get();
            $users = $users->merge($admins);
        }

        return $users->unique('id')->values();
    }

    /**
     * @param  Collection<int, User>  $users
     * @param  array<string, string>  $data
     * @param  array<string, scalar|null>  $context
     */
    private function deliverDirectToUsers(
        Collection $users,
        string $title,
        string $body,
        array $data,
        array $context,
    ): int {
        $sent = 0;
        $now = now();

        foreach ($users as $user) {
            UserNotification::query()->create([
                'user_id' => $user->id,
                'notification_scenario_id' => null,
                'scenario_slug' => 'direct',
                'title' => $title,
                'body' => $body,
                'link_url' => null,
                'metadata' => $context,
                'created_at' => $now,
            ]);

            if (trim((string) ($user->fcm_token ?? '')) === '') {
                continue;
            }

            $result = $this->firebaseMessaging->sendToUser($user, $title, $body, $data, null);
            if ($result['ok'] ?? false) {
                $sent++;
            }
        }

        return $sent;
    }

    /**
     * @param  array<string, scalar|null>  $context
     */
    private function renderTemplate(string $template, array $context): string
    {
        return preg_replace_callback('/\{([a-z0-9_]+)\}/i', static function (array $matches) use ($context) {
            $key = $matches[1];
            $value = $context[$key] ?? '';

            return trim((string) $value);
        }, $template) ?? $template;
    }

    /** @return Collection<int, User> */
    private function resolveRecipientUsers(NotificationScenario $scenario): Collection
    {
        $roleNames = $scenario->roles->pluck('name')->filter()->values()->all();
        $users = collect();

        if ($roleNames !== []) {
            $users = User::query()
                ->whereHas('roles', fn ($query) => $query->whereIn('name', $roleNames))
                ->get();
        }

        if ($scenario->notify_admin) {
            $admins = User::query()
                ->whereHas('roles', fn ($query) => $query->whereIn('name', ['Admin', 'Super Admin']))
                ->get();
            $users = $users->merge($admins);
        }

        return $users->unique('id')->values();
    }

    /**
     * @param  Collection<int, User>  $users
     * @param  array<string, scalar|null>  $context
     */
    private function deliverToUsers(
        Collection $users,
        NotificationScenario $scenario,
        string $title,
        string $body,
        array $data,
        array $context,
        ?string $linkPath,
        ?string $linkUrl,
    ): int {
        $sent = 0;
        $now = now();

        foreach ($users as $user) {
            UserNotification::query()->create([
                'user_id' => $user->id,
                'notification_scenario_id' => $scenario->id,
                'scenario_slug' => $scenario->slug,
                'title' => $title,
                'body' => $body,
                'link_url' => $linkPath,
                'metadata' => $context,
                'created_at' => $now,
            ]);

            if (trim((string) ($user->fcm_token ?? '')) === '') {
                continue;
            }

            $result = $this->firebaseMessaging->sendToUser($user, $title, $body, $data, $linkUrl);
            if ($result['ok'] ?? false) {
                $sent++;
            }
        }

        return $sent;
    }

    /**
     * @param  array<string, scalar|null>  $context
     * @return array<string, string>
     */
    private function stringifyContext(array $context): array
    {
        $out = [];
        foreach ($context as $key => $value) {
            if ($value === null) {
                continue;
            }
            $out[(string) $key] = Str::limit((string) $value, 900, '');
        }

        return $out;
    }
}
