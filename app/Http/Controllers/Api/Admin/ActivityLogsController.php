<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Crm\ErpOrder;
use App\Services\ActivityLogActorDisplay;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class ActivityLogsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $userId = (int) $request->query('user_id', 0);
        $action = trim((string) $request->query('action', ''));
        $entityType = trim((string) $request->query('entity_type', ''));
        $entityId = (int) $request->query('entity_id', 0);
        $from = trim((string) $request->query('date_from', ''));
        $to = trim((string) $request->query('date_to', ''));

        $query = ActivityLog::query()->with(['actor:id,name,email']);

        if ($q !== '') {
            $like = '%'.addcslashes($q, '%_\\').'%';
            $query->where(function ($inner) use ($q, $like) {
                $inner->where('action', 'like', $like)
                    ->orWhere('entity_type', 'like', $like)
                    ->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.source_order_id')) LIKE ?", [$like])
                    ->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.order_id')) LIKE ?", [$like])
                    ->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.serial_number')) LIKE ?", [$like])
                    ->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.name')) LIKE ?", [$like])
                    ->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.email')) LIKE ?", [$like]);

                if (ctype_digit($q)) {
                    $inner->orWhere('entity_id', (int) $q);
                }

                $matchingOrderIds = ErpOrder::query()
                    ->where('source_order_id', 'like', $like)
                    ->pluck('id');

                if ($matchingOrderIds->isNotEmpty()) {
                    $inner->orWhere(function ($orderMatch) use ($matchingOrderIds) {
                        $orderMatch->where('entity_type', 'erp_order')
                            ->whereIn('entity_id', $matchingOrderIds);
                    });
                }
            });
        }
        if ($userId > 0) {
            $query->where('actor_user_id', $userId);
        }
        if ($action !== '') {
            $query->where('action', $action);
        }
        if ($entityType !== '') {
            $query->where('entity_type', $entityType);
        }
        if ($entityId > 0) {
            $query->where('entity_id', $entityId);
        }

        $fromTs = $from !== '' ? Carbon::parse($from, config('app.timezone'))->startOfDay() : null;
        $toTs = $to !== '' ? Carbon::parse($to, config('app.timezone'))->endOfDay() : null;
        if ($fromTs) {
            $query->where('created_at', '>=', $fromTs);
        }
        if ($toTs) {
            $query->where('created_at', '<=', $toTs);
        }

        $page = max(1, (int) ($request->query('page', 1) ?? 1));
        $perPage = min(max((int) ($request->query('per_page', 10) ?? 10), 1), 100);

        $paginator = $query
            ->latest('id')
            ->paginate($perPage, ['*'], 'page', $page);

        $items = $paginator->getCollection()
            ->map(function (ActivityLog $log) {
                return [
                    'id' => $log->id,
                    'action' => (string) $log->action,
                    'entity_type' => $log->entity_type ? (string) $log->entity_type : null,
                    'entity_id' => $log->entity_id ? (int) $log->entity_id : null,
                    'metadata' => $log->metadata,
                    'ip' => $log->ip ? (string) $log->ip : null,
                    'user_agent' => $log->user_agent ? (string) $log->user_agent : null,
                    'actor' => $log->actor ? [
                        'id' => $log->actor->id,
                        'name' => (string) $log->actor->name,
                        'email' => (string) $log->actor->email,
                        'display_name' => ActivityLogActorDisplay::resolve($log->actor),
                    ] : null,
                    'created_at' => optional($log->created_at)->toISOString(),
                ];
            })
            ->values();

        return response()->json([
            'data' => $items,
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function actions(): JsonResponse
    {
        $actions = ActivityLog::query()
            ->select('action')
            ->distinct()
            ->orderBy('action')
            ->pluck('action')
            ->map(fn ($action) => (string) $action)
            ->filter(fn (string $action) => $action !== '')
            ->values();

        return response()->json([
            'data' => $actions,
        ]);
    }
}
