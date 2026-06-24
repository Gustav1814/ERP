<?php

namespace App\Services\Crm;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\ActivityLogActorDisplay;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AdminDashboardService
{
    public function __construct(
        private readonly ItadDashboardService $itadDashboardService,
        private readonly MarketplaceDashboardService $marketplaceDashboardService,
        private readonly DockDashboardService $dockDashboardService,
    ) {}

    /**
     * @param  list<string>  $permissions
     * @return array<string, mixed>
     */
    public function build(User $user, array $permissions): array
    {
        $canManageUsers = in_array('users.manage', $permissions, true);
        $canViewAudit = in_array('auditlogs.view', $permissions, true);
        $canViewSettings = in_array('settings.view', $permissions, true)
            || in_array('settings.manage', $permissions, true);

        $summary = DashboardSummaryQueries::build(10);
        $itad = $this->itadDashboardService->buildMetricsSummary($user);
        $marketplace = $this->marketplaceDashboardService->buildMetricsSummary($user);
        $dock = $this->dockDashboardService->buildMetricsSummary();

        $workflowAttention = (int) ($itad['sla_attention'] ?? 0)
            + (int) ($marketplace['returns_today'] ?? 0)
            + (int) ($dock['sorting_in_progress'] ?? 0);

        $metrics = [
            'companies_count' => (int) $summary['companies_count'],
            'orders_count' => (int) $summary['orders_count'],
            'orders_in_progress' => (int) $summary['in_progress'],
            'orders_completed' => (int) $summary['completed'],
            'new_orders_24h' => (int) $summary['new_from_crm_24h'],
            'workflow_attention' => $workflowAttention,
        ];

        if ($canManageUsers) {
            $metrics['users_count'] = User::query()->count();
            $metrics['active_users_7d'] = $this->countActiveUsers7d();
        }

        $payload = [
            'generated_at' => now()->toIso8601String(),
            'metrics' => $metrics,
            'workflow_health' => [
                'dock' => $dock,
                'itad' => $itad,
                'marketplace' => $marketplace,
            ],
            'order_trend_7d' => $summary['last_7_days'],
            'industry_mix' => $summary['industry_data']->values()->all(),
            'recent_orders' => $summary['recent_orders']->values()->all(),
            'admin_links' => $this->buildAdminLinks($canManageUsers, $canViewAudit, $canViewSettings),
        ];

        if ($canManageUsers) {
            $payload['users_by_role'] = $this->buildUsersByRole();
        }

        if ($canViewAudit) {
            $payload['recent_activity'] = $this->buildRecentActivity();
        }

        return $payload;
    }


    private function countActiveUsers7d(): int
    {
        if (! Schema::hasTable('activity_logs')) {
            return 0;
        }

        return (int) DB::table('activity_logs')
            ->where('created_at', '>=', now()->subDays(7))
            ->whereNotNull('actor_user_id')
            ->distinct('actor_user_id')
            ->count('actor_user_id');
    }

    /**
     * @return list<array{role: string, count: int}>
     */
    private function buildUsersByRole(): array
    {
        if (! Schema::hasTable('model_has_roles') || ! Schema::hasTable('roles')) {
            return [];
        }

        return DB::table('model_has_roles')
            ->join('roles', 'roles.id', '=', 'model_has_roles.role_id')
            ->where('model_has_roles.model_type', User::class)
            ->selectRaw('roles.name as role, COUNT(*) as count')
            ->groupBy('roles.name')
            ->orderByDesc('count')
            ->get()
            ->map(fn ($row) => [
                'role' => (string) $row->role,
                'count' => (int) $row->count,
            ])
            ->values()
            ->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildRecentActivity(): array
    {
        if (! Schema::hasTable('activity_logs')) {
            return [];
        }

        return ActivityLog::query()
            ->with(['actor:id,name,email'])
            ->latest('id')
            ->limit(12)
            ->get()
            ->map(fn (ActivityLog $log) => [
                'id' => (int) $log->id,
                'action' => (string) $log->action,
                'entity_type' => $log->entity_type ? (string) $log->entity_type : null,
                'entity_id' => $log->entity_id ? (int) $log->entity_id : null,
                'actor_name' => ActivityLogActorDisplay::resolve($log->actor),
                'created_at' => optional($log->created_at)->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    /**
     * @return list<array{label: string, route: string}>
     */
    private function buildAdminLinks(bool $canManageUsers, bool $canViewAudit, bool $canViewSettings): array
    {
        $links = [];

        if ($canManageUsers) {
            $links[] = ['label' => 'User management', 'route' => 'users'];
        }
        if ($canViewAudit) {
            $links[] = ['label' => 'Activity logs', 'route' => 'activity'];
        }
        if ($canViewSettings) {
            $links[] = ['label' => 'Notification settings', 'route' => 'settings/notifications'];
        }

        return $links;
    }
}
