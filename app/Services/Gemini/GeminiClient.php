<?php

namespace App\Services\Gemini;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class GeminiClient
{
    /**
     * @param  array<int, array{text: string}>  $parts
     */
    public function generateText(array $parts): string
    {
        $apiKey = trim((string) config('services.gemini.api_key'));
        $model = trim((string) config('services.gemini.model', 'gemini-2.5-flash'));
        $timeout = (int) config('services.gemini.timeout_seconds', 45);

        if ($apiKey === '') {
            throw new RuntimeException('Gemini API key is not configured.');
        }
        if ($model === '') {
            throw new RuntimeException('Gemini model is not configured.');
        }

        $response = Http::timeout(max(5, $timeout))
            ->acceptJson()
            ->post(
                sprintf('https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s', $model, $apiKey),
                [
                    'contents' => [[
                        'role' => 'user',
                        'parts' => $parts,
                    ]],
                    'generationConfig' => [
                        'temperature' => 0.1,
                    ],
                ],
            );

        if (! $response->successful()) {
            $error = (string) ($response->json('error.message') ?? $response->body());
            throw new RuntimeException($error !== '' ? $error : 'Gemini request failed.');
        }

        $text = (string) ($response->json('candidates.0.content.parts.0.text') ?? '');
        if (trim($text) === '') {
            throw new RuntimeException('Gemini returned an empty response.');
        }

        return $text;
    }
}

