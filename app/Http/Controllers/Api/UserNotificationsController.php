<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserNotificationsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated.'], 401);
        }

        $limit = min(50, max(1, (int) $request->query('limit', 20)));
        $onlyUnread = filter_var($request->query('unread_only', false), FILTER_VALIDATE_BOOLEAN);

        $query = UserNotification::query()
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id');

        if ($onlyUnread) {
            $query->whereNull('read_at');
        }

        $notifications = $query->limit($limit)->get()->map(fn (UserNotification $row) => $this->payload($row));
        $unreadCount = UserNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'status' => 'ok',
            'data' => [
                'notifications' => $notifications,
                'unread_count' => $unreadCount,
            ],
        ]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated.'], 401);
        }

        $count = UserNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'status' => 'ok',
            'data' => ['unread_count' => $count],
        ]);
    }

    public function markRead(Request $request, UserNotification $userNotification): JsonResponse
    {
        $user = $request->user();
        if (! $user || (int) $userNotification->user_id !== (int) $user->id) {
            return response()->json(['status' => 'error', 'message' => 'Notification not found.'], 404);
        }

        if ($userNotification->read_at === null) {
            $userNotification->forceFill(['read_at' => now()])->save();
        }

        return response()->json([
            'status' => 'ok',
            'data' => $this->payload($userNotification->fresh()),
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated.'], 401);
        }

        $updated = UserNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'status' => 'ok',
            'data' => ['marked_read' => $updated],
        ]);
    }

    public function destroy(Request $request, UserNotification $userNotification): JsonResponse
    {
        $user = $request->user();
        if (! $user || (int) $userNotification->user_id !== (int) $user->id) {
            return response()->json(['status' => 'error', 'message' => 'Notification not found.'], 404);
        }

        $wasUnread = $userNotification->read_at === null;
        $userNotification->delete();

        return response()->json([
            'status' => 'ok',
            'data' => ['deleted' => true, 'was_unread' => $wasUnread],
        ]);
    }

    /** @return array<string, mixed> */
    private function payload(UserNotification $row): array
    {
        return [
            'id' => $row->id,
            'title' => $row->title,
            'body' => $row->body,
            'link_url' => $row->link_url,
            'scenario_slug' => $row->scenario_slug,
            'metadata' => $row->metadata ?? [],
            'read_at' => $row->read_at?->toIso8601String(),
            'is_read' => $row->read_at !== null,
            'created_at' => $row->created_at?->toIso8601String(),
        ];
    }
}
