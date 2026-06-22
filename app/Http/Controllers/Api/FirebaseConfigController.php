<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class FirebaseConfigController extends Controller
{
    public function show(): JsonResponse
    {
        $web = (array) config('firebase.web', []);
        $configured = collect($web)->filter(static fn ($value) => trim((string) $value) !== '')->isNotEmpty()
            && trim((string) config('firebase.vapid_key')) !== '';

        return response()->json([
            'data' => [
                'configured' => $configured,
                'web' => $web,
                'vapid_key' => (string) config('firebase.vapid_key'),
            ],
        ]);
    }
}
