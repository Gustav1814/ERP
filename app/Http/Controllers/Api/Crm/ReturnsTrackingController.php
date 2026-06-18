<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Services\Crm\ReturnsTrackingSyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Throwable;

class ReturnsTrackingController extends Controller
{
    public function __construct(
        private readonly ReturnsTrackingSyncService $syncService,
    ) {
    }

    /**
     * Called from hb_im when Returns platform tracking is created or updated.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'order_id' => ['required', 'string', 'max:150'],
            'returned' => ['nullable', 'integer', 'in:0,1'],
            'returned_date' => ['nullable', 'date'],
        ]);

        try {
            $result = $this->syncService->sync(
                (string) $validated['order_id'],
                (int) ($validated['returned'] ?? 1),
                isset($validated['returned_date']) ? (string) $validated['returned_date'] : null,
            );

            return response()->json([
                'status' => 'ok',
                'data' => $result,
            ]);
        } catch (Throwable $e) {
            Log::error('Returns tracking sync failed', [
                'order_id' => $validated['order_id'] ?? null,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'status' => 'error',
                'message' => 'Failed to sync returns tracking.',
            ], 500);
        }
    }
}
