<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthLogoutController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user) {
            $user->forceFill([
                'fcm_token' => null,
                'fcm_token_updated_at' => null,
            ])->save();

            if ($request->user()->currentAccessToken()) {
                $request->user()->currentAccessToken()->delete();
            }
        }

        return response()->json(['ok' => true]);
    }
}

