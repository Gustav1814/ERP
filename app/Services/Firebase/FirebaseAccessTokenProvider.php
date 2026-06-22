<?php

namespace App\Services\Firebase;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class FirebaseAccessTokenProvider
{
    public function getAccessToken(): string
    {
        return Cache::remember('firebase.messaging.access_token', 3300, function (): string {
            return $this->requestAccessToken();
        });
    }

    public function forgetCachedToken(): void
    {
        Cache::forget('firebase.messaging.access_token');
    }

    private function requestAccessToken(): string
    {
        $clientEmail = trim((string) config('firebase.credentials.client_email'));
        $privateKey = $this->normalizePrivateKey((string) config('firebase.credentials.private_key'));
        $tokenUri = trim((string) config('firebase.credentials.token_uri', 'https://oauth2.googleapis.com/token'));

        if ($clientEmail === '' || $privateKey === '') {
            throw new RuntimeException('Firebase service account credentials are not configured.');
        }

        $now = time();
        $header = $this->base64UrlEncode(json_encode(['alg' => 'RS256', 'typ' => 'JWT'], JSON_THROW_ON_ERROR));
        $claims = $this->base64UrlEncode(json_encode([
            'iss' => $clientEmail,
            'sub' => $clientEmail,
            'aud' => $tokenUri,
            'iat' => $now,
            'exp' => $now + 3600,
            'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
        ], JSON_THROW_ON_ERROR));

        $unsigned = $header.'.'.$claims;
        $signature = '';
        $key = openssl_pkey_get_private($privateKey);
        if ($key === false) {
            throw new RuntimeException('Unable to parse Firebase private key.');
        }

        $signed = openssl_sign($unsigned, $signature, $key, OPENSSL_ALGO_SHA256);
        if (! $signed) {
            throw new RuntimeException('Unable to sign Firebase access token request.');
        }

        $jwt = $unsigned.'.'.$this->base64UrlEncode($signature);

        $response = Http::asForm()->post($tokenUri, [
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $jwt,
        ]);

        if (! $response->successful()) {
            throw new RuntimeException('Firebase access token request failed: '.$response->body());
        }

        $token = trim((string) ($response->json('access_token') ?? ''));
        if ($token === '') {
            throw new RuntimeException('Firebase access token response was empty.');
        }

        return $token;
    }

    private function normalizePrivateKey(string $privateKey): string
    {
        $privateKey = trim($privateKey);
        if ($privateKey === '') {
            return '';
        }

        return str_replace('\\n', "\n", $privateKey);
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
