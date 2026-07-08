<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Models\Ai\AiReportConversation;
use App\Models\Ai\AiReportMessage;
use App\Services\Ai\AiReportingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class AiReportingController extends Controller
{
    public function __construct(
        private readonly AiReportingService $service,
    ) {}

    public function conversations(Request $request): JsonResponse
    {
        $userId = (int) $request->user()->id;
        $items = AiReportConversation::query()
            ->where('user_id', $userId)
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get(['id', 'title', 'updated_at', 'created_at']);

        return response()->json(['data' => $items]);
    }

    public function createConversation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
        ]);

        $conversation = AiReportConversation::query()->create([
            'user_id' => (int) $request->user()->id,
            'title' => trim((string) ($data['title'] ?? '')) ?: 'New chat',
        ]);

        return response()->json(['data' => $conversation], 201);
    }

    public function messages(Request $request, int $conversation): JsonResponse
    {
        $record = $this->conversationForUser($request, $conversation);
        if (! $record) {
            return response()->json(['message' => 'Conversation not found.'], 404);
        }

        $messages = $record->messages()
            ->orderBy('id')
            ->get(['id', 'role', 'content', 'generated_sql', 'result_json', 'error', 'created_at']);

        return response()->json([
            'data' => [
                'conversation' => $record,
                'messages' => $messages,
            ],
        ]);
    }

    public function deleteConversation(Request $request, int $conversation): JsonResponse
    {
        $record = $this->conversationForUser($request, $conversation);
        if (! $record) {
            return response()->json(['message' => 'Conversation not found.'], 404);
        }

        $record->delete();

        return response()->json(['status' => 'ok']);
    }

    public function ask(Request $request, int $conversation): JsonResponse
    {
        $record = $this->conversationForUser($request, $conversation);
        if (! $record) {
            return response()->json(['message' => 'Conversation not found.'], 404);
        }

        $data = $request->validate([
            'message' => ['required', 'string', 'max:10000'],
        ]);
        $question = trim((string) $data['message']);

        $userMessage = $record->messages()->create([
            'role' => AiReportMessage::ROLE_USER,
            'content' => $question,
            'created_at' => now(),
        ]);

        if (! $record->title || trim((string) $record->title) === '' || trim((string) $record->title) === 'New chat') {
            $record->title = mb_substr($question, 0, 120);
            $record->save();
        }

        $history = $record->messages()
            ->orderBy('id')
            ->limit(20)
            ->get(['role', 'content'])
            ->map(static fn (AiReportMessage $m): array => [
                'role' => (string) $m->role,
                'content' => (string) $m->content,
            ])
            ->all();

        try {
            $result = $this->service->ask($question, $history);
            $assistantMessage = $record->messages()->create([
                'role' => AiReportMessage::ROLE_ASSISTANT,
                'content' => (string) ($result['answer'] ?? ''),
                'generated_sql' => (string) ($result['sql'] ?? ''),
                'result_json' => [
                    'columns' => $result['columns'] ?? [],
                    'rows' => $result['rows'] ?? [],
                    'pagination' => $result['pagination'] ?? null,
                ],
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            $assistantMessage = $record->messages()->create([
                'role' => AiReportMessage::ROLE_ASSISTANT,
                'content' => 'I could not complete that request.',
                'error' => $e instanceof RuntimeException ? $e->getMessage() : 'Unable to answer this query.',
                'created_at' => now(),
            ]);
        }

        $record->touch();

        return response()->json([
            'data' => [
                'conversation' => $record->fresh(['messages'])?->only(['id', 'title', 'updated_at', 'created_at']),
                'user_message' => $userMessage,
                'assistant_message' => $assistantMessage,
            ],
        ]);
    }

    public function messageResults(Request $request, int $conversation, int $message): JsonResponse
    {
        $record = $this->conversationForUser($request, $conversation);
        if (! $record) {
            return response()->json(['message' => 'Conversation not found.'], 404);
        }

        $assistantMessage = $record->messages()
            ->where('id', $message)
            ->where('role', AiReportMessage::ROLE_ASSISTANT)
            ->first(['id', 'generated_sql', 'result_json']);

        if (! $assistantMessage) {
            return response()->json(['message' => 'Message not found.'], 404);
        }

        $sql = trim((string) ($assistantMessage->generated_sql ?? ''));
        if ($sql === '') {
            return response()->json(['message' => 'This message has no query results.'], 404);
        }

        $data = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:500'],
        ]);

        try {
            $result = $this->service->fetchPage(
                $sql,
                (int) ($data['page'] ?? 1),
                (int) ($data['per_page'] ?? 100),
            );
        } catch (\Throwable $e) {
            return response()->json([
                'message' => $e instanceof RuntimeException ? $e->getMessage() : 'Unable to load query results.',
            ], 422);
        }

        return response()->json(['data' => $result]);
    }

    private function conversationForUser(Request $request, int $conversationId): ?AiReportConversation
    {
        return AiReportConversation::query()
            ->where('id', $conversationId)
            ->where('user_id', (int) $request->user()->id)
            ->first();
    }
}

