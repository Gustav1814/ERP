<?php

namespace App\Services\Crm;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class CrmLeadInformationService
{
    /**
     * @return array{
     *     found: bool,
     *     lead_message?: string,
     *     gallery_images?: list<string>,
     *     message?: string
     * }
     */
    public function fetchBySourceOrderId(string $sourceOrderId): array
    {
        $sourceOrderId = trim($sourceOrderId);
        if ($sourceOrderId === '') {
            return [
                'found' => false,
                'message' => 'No source order ID on this ERP order.',
            ];
        }

        $baseUrl = rtrim((string) config('services.crm_source.base_url', ''), '/');
        if ($baseUrl === '') {
            return [
                'found' => false,
                'message' => 'CRM source URL is not configured.',
            ];
        }

        try {
            $request = Http::timeout((int) config('services.crm_source.timeout_seconds', 8))
                ->acceptJson();

            $secret = trim((string) config('services.crm_source.secret', ''));
            if ($secret !== '') {
                $request = $request->withHeaders(['X-Handoff-Secret' => $secret]);
            }

            $response = $request->get(
                $baseUrl.'/api/v1/get-lead-by-source-id/'.rawurlencode($sourceOrderId),
            );

            if (! $response->successful()) {
                Log::warning('CRM lead information request failed.', [
                    'source_order_id' => $sourceOrderId,
                    'status' => $response->status(),
                ]);

                return [
                    'found' => false,
                    'message' => 'Unable to load lead information from CRM.',
                ];
            }

            $payload = (array) $response->json();
            if (($payload['status'] ?? '') === 'success') {
                $galleryImages = [];
                foreach ((array) ($payload['gallery_images'] ?? []) as $url) {
                    $normalized = trim((string) $url);
                    if ($normalized !== '') {
                        $galleryImages[] = $normalized;
                    }
                }

                return [
                    'found' => true,
                    'lead_message' => trim((string) ($payload['lead_message'] ?? '')),
                    'gallery_images' => $galleryImages,
                ];
            }

            return [
                'found' => false,
                'message' => trim((string) ($payload['message'] ?? 'Lead not found')) ?: 'Lead not found',
            ];
        } catch (\Throwable $e) {
            Log::warning('CRM lead information request threw.', [
                'source_order_id' => $sourceOrderId,
                'message' => $e->getMessage(),
            ]);

            return [
                'found' => false,
                'message' => 'Unable to load lead information from CRM.',
            ];
        }
    }
}
