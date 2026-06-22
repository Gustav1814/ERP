<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FcmTokenController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'fcm_token' => ['required', 'string', 'max:4096'],
        ]);

        $user = $request->user();
        $user->forceFill([
            'fcm_token' => trim($validated['fcm_token']),
            'fcm_token_updated_at' => now(),
        ])->save();

        return response()->json([
            'status' => 'ok',
            'data' => [
                'fcm_token_updated_at' => optional($user->fcm_token_updated_at)?->toIso8601String(),
            ],
        ]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->forceFill([
            'fcm_token' => null,
            'fcm_token_updated_at' => null,
        ])->save();

        return response()->json(['status' => 'ok']);
    }
}
