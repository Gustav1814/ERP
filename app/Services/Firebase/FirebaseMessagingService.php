<?php

namespace App\Services\Firebase;

use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class FirebaseMessagingService
{
    public function __construct(
        private readonly FirebaseAccessTokenProvider $accessTokenProvider,
    ) {}

    public function isConfigured(): bool
    {
        $projectId = trim((string) config('firebase.project_id'));
        $clientEmail = trim((string) config('firebase.credentials.client_email'));
        $privateKey = trim((string) config('firebase.credentials.private_key'));

        return $projectId !== '' && $clientEmail !== '' && $privateKey !== '';
    }

    /**
     * @param  array<string, string>  $data
     * @return array{ok: bool, message_id?: string, error?: string}
     */
    public function sendToToken(string $token, string $title, string $body, array $data = [], ?string $link = null): array
    {
        $token = trim($token);
        if ($token === '') {
            return ['ok' => false, 'error' => 'FCM token is empty.'];
        }

        $message = [
            'token' => $token,
            'notification' => [
                'title' => $title,
                'body' => $body,
            ],
        ];

        if ($data !== []) {
            $message['data'] = array_map(static fn ($value) => (string) $value, $data);
        }

        $link = trim((string) ($link ?? ''));
        if ($link !== '') {
            $message['webpush'] = [
                'fcm_options' => [
                    'link' => $link,
                ],
            ];
        }

        return $this->sendMessage($message);
    }

    /**
     * @param  array<string, string>  $data
     * @return array{ok: bool, message_id?: string, error?: string}
     */
    public function sendToUser(User $user, string $title, string $body, array $data = [], ?string $link = null): array
    {
        $token = trim((string) ($user->fcm_token ?? ''));
        if ($token === '') {
            return ['ok' => false, 'error' => 'User has no FCM token.'];
        }

        return $this->sendToToken($token, $title, $body, $data, $link);
    }

    /**
     * @param  array<string, mixed>  $message
     * @return array{ok: bool, message_id?: string, error?: string}
     */
    private function sendMessage(array $message): array
    {
        if (! $this->isConfigured()) {
            return ['ok' => false, 'error' => 'Firebase messaging is not configured.'];
        }

        $projectId = trim((string) config('firebase.project_id'));
        $url = "https://fcm.googleapis.com/v1/projects/{$projectId}/messages:send";

        try {
            $accessToken = $this->accessTokenProvider->getAccessToken();
        } catch (RuntimeException $exception) {
            Log::warning('firebase.messaging.access_token_failed', ['message' => $exception->getMessage()]);

            return ['ok' => false, 'error' => $exception->getMessage()];
        }

        $response = Http::withToken($accessToken)
            ->acceptJson()
            ->post($url, ['message' => $message]);

        if ($response->status() === 401) {
            $this->accessTokenProvider->forgetCachedToken();
        }

        if (! $response->successful()) {
            $error = (string) ($response->json('error.message') ?? $response->body());
            Log::warning('firebase.messaging.send_failed', [
                'status' => $response->status(),
                'error' => $error,
            ]);

            return ['ok' => false, 'error' => $error];
        }

        return [
            'ok' => true,
            'message_id' => (string) ($response->json('name') ?? ''),
        ];
    }
}
