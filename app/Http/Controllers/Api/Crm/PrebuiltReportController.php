<?php

namespace App\Http\Controllers\Api\Crm;

use App\Http\Controllers\Controller;
use App\Services\Crm\ErpDocumentReportService;
use App\Services\Crm\PrebuiltReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PrebuiltReportController extends Controller
{
    public function index(Request $request, PrebuiltReportService $reports): JsonResponse
    {
        $validated = $request->validate([
            'preset' => ['required', 'string', 'max:80'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'itad_stage' => ['nullable', Rule::in(['all', 'pending', 'in_progress', 'completed'])],
        ]);

        $records = $reports->records(
            (string) $validated['preset'],
            $validated['from'] ?? null,
            $validated['to'] ?? null,
            (string) ($validated['itad_stage'] ?? 'all'),
        );

        return response()->json([
            'data' => [
                'generated_at' => now()->toISOString(),
                'records' => $records,
            ],
        ]);
    }

    public function resolveOrder(Request $request, PrebuiltReportService $reports): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['required', 'string', 'max:120'],
        ]);

        return response()->json([
            'data' => $reports->resolveOrder((string) $validated['q']),
        ]);
    }

    public function orderJourney(int $order, PrebuiltReportService $reports): JsonResponse
    {
        return response()->json([
            'data' => $reports->orderJourney($order),
        ]);
    }

    public function document(Request $request, ErpDocumentReportService $reports)
    {
        $validated = $request->validate([
            'period' => ['nullable', Rule::in(['weekly', 'monthly'])],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'format' => ['nullable', Rule::in(['pdf', 'docx'])],
        ]);

        $user = $request->user();
        if (! $user) {
            abort(401);
        }

        $format = (string) ($validated['format'] ?? 'pdf');
        $document = $format === 'docx'
            ? $reports->generateDocx($user, (string) ($validated['period'] ?? 'monthly'), $validated['from'] ?? null, $validated['to'] ?? null)
            : $reports->generatePdf($user, (string) ($validated['period'] ?? 'monthly'), $validated['from'] ?? null, $validated['to'] ?? null);

        return response($document['binary'], 200, [
            'Content-Type' => $document['content_type'],
            'Content-Disposition' => 'attachment; filename="'.$document['filename'].'"',
        ]);
    }
}
