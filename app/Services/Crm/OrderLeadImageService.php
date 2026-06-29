<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * CRM lead gallery images stored in {@see ErpOrder::$lead_images_json} → `erp_order_media` (`lead_image`).
 */
class OrderLeadImageService
{
    public function __construct(
        private readonly OrderCertificateService $certificates,
    ) {}

    public function supportsDirectUpload(): bool
    {
        return $this->certificates->supportsDirectUpload();
    }

    public function normalizeImages(array $items): array
    {
        return $this->certificates->normalizeCertificates($items);
    }

    public function imageExists(string $path): bool
    {
        return $this->certificates->certificateExists($path);
    }

    /**
     * @param  array<int, mixed>  $galleryImages
     * @return array<int, array{name: string, path: ?string, url: ?string}>
     */
    public function importGalleryImages(ErpOrder $order, array $galleryImages): array
    {
        $rows = [];
        foreach ($galleryImages as $item) {
            $normalized = $this->normalizeIncomingGalleryItem($item);
            if ($normalized === null) {
                continue;
            }

            $stored = $this->importRemoteImage($order, $normalized['url'], $normalized['name']);
            if ($stored !== null) {
                $rows[] = $stored;
            }
        }

        return $rows;
    }

    /**
     * @return array{name: string, url: string}|null
     */
    private function normalizeIncomingGalleryItem(mixed $item): ?array
    {
        if (is_string($item)) {
            $url = trim($item);
            if ($url === '') {
                return null;
            }

            return [
                'name' => basename(parse_url($url, PHP_URL_PATH) ?: 'lead-image.jpg'),
                'url' => $url,
            ];
        }

        if (! is_array($item)) {
            return null;
        }

        $url = trim((string) ($item['url'] ?? ''));
        if ($url === '') {
            return null;
        }

        $name = trim((string) ($item['name'] ?? ''));
        if ($name === '') {
            $name = basename(parse_url($url, PHP_URL_PATH) ?: 'lead-image.jpg');
        }

        return ['name' => $name, 'url' => $url];
    }

    /**
     * @return array{name: string, path: ?string, url: ?string}|null
     */
    private function importRemoteImage(ErpOrder $order, string $url, string $displayName): ?array
    {
        try {
            $response = Http::timeout(30)->get($url);
            if (! $response->successful()) {
                Log::warning('CRM lead image download failed.', [
                    'erp_order_id' => $order->id,
                    'url' => $url,
                    'status' => $response->status(),
                ]);

                return [
                    'name' => $displayName,
                    'path' => null,
                    'url' => $url,
                ];
            }

            $safeName = Str::random(8).'-lead-'.preg_replace(
                '/[^A-Za-z0-9._-]/',
                '_',
                basename($displayName !== '' ? $displayName : 'lead-image.jpg'),
            );
            if (! str_contains($safeName, '.')) {
                $ext = pathinfo(parse_url($url, PHP_URL_PATH) ?: '', PATHINFO_EXTENSION);
                $safeName .= $ext !== '' ? '.'.$ext : '.jpg';
            }

            $relativePath = 'orders/'.$order->id.'/'.$safeName;
            Storage::disk($this->certificates->certificateDisk())->put($relativePath, $response->body());
            $path = $this->certificates->normalizeCertificateObjectPath($relativePath);

            return [
                'name' => $displayName !== '' ? $displayName : basename($path),
                'path' => $path,
                'url' => null,
            ];
        } catch (\Throwable $e) {
            Log::warning('CRM lead image import threw.', [
                'erp_order_id' => $order->id,
                'url' => $url,
                'message' => $e->getMessage(),
            ]);

            return [
                'name' => $displayName,
                'path' => null,
                'url' => $url,
            ];
        }
    }

    /**
     * @param  array<int, array{name: string, size: int}>  $filesMeta
     * @return array<int, array{path: string, url: string, headers: array<string, string>}>
     */
    public function presignImageUploads(ErpOrder $order, array $filesMeta): array
    {
        if (! $this->supportsDirectUpload()) {
            throw new RuntimeException('Direct lead image upload requires the erp_certificates S3 disk.');
        }

        /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
        $disk = Storage::disk($this->certificates->certificateDisk());
        $expiration = now()->addMinutes(max(5, (int) env('AWS_CERTIFICATES_PRESIGN_UPLOAD_MINUTES', 15)));

        $uploads = [];
        foreach ($filesMeta as $meta) {
            $originalName = trim((string) ($meta['name'] ?? ''));
            if ($originalName === '') {
                continue;
            }

            $contentType = $this->contentTypeForFilename($originalName);
            $safeName = Str::random(8).'-lead-'.preg_replace('/[^A-Za-z0-9._-]/', '_', basename($originalName));
            $relativePath = 'orders/'.$order->id.'/'.$safeName;

            $signed = $disk->temporaryUploadUrl($relativePath, $expiration, [
                'ContentType' => $contentType,
            ]);

            $headers = $this->flattenPresignedPutHeaders(is_array($signed['headers'] ?? null) ? $signed['headers'] : []);

            $uploads[] = [
                'path' => $this->certificates->normalizeCertificateObjectPath($relativePath),
                'url' => (string) ($signed['url'] ?? ''),
                'headers' => $headers,
            ];
        }

        return $uploads;
    }

    /**
     * @param  array<string|int, mixed>  $raw
     * @return array<string, string>
     */
    private function flattenPresignedPutHeaders(array $raw): array
    {
        $out = [];
        foreach ($raw as $name => $values) {
            $lower = strtolower((string) $name);
            if (in_array($lower, ['host', 'content-length'], true)) {
                continue;
            }
            $val = is_array($values) ? ($values[0] ?? '') : (string) $values;
            $val = trim((string) $val);
            if ($val === '') {
                continue;
            }
            $out[(string) $name] = $val;
        }

        return $out;
    }

    public function contentTypeForFilename(string $name): string
    {
        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));

        return match ($ext) {
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            'heic' => 'image/heic',
            'heif' => 'image/heif',
            default => 'application/octet-stream',
        };
    }

    /**
     * @param  array<int, array{name: string, path: string, url: ?string}>  $newRows
     * @return array{merged: array<int, array{name: string, path: ?string, url: ?string}>, order: ErpOrder}
     */
    public function persistNewImageRows(ErpOrder $order, array $newRows): array
    {
        return DB::transaction(function () use ($order, $newRows) {
            $order->refresh();
            $existingRaw = (array) ($order->lead_images_json ?? []);
            $merged = $this->certificates->mergeAppendedRows($existingRaw, $newRows);
            $order->setAttribute('lead_images_json', $merged);
            $order->save();
            $order->refresh();

            return ['merged' => $merged, 'order' => $order];
        });
    }

    /**
     * @return array{merged: array<int, array<string, mixed>>, order: ErpOrder}
     */
    public function removeImageAtIndex(ErpOrder $order, int $imageIndex): array
    {
        if ($imageIndex < 0) {
            throw new RuntimeException('Lead image not found.');
        }

        return DB::transaction(function () use ($order, $imageIndex) {
            $order->refresh();
            $rows = array_values($this->normalizeImages((array) ($order->lead_images_json ?? [])));
            if (! array_key_exists($imageIndex, $rows)) {
                throw new RuntimeException('Lead image not found.');
            }

            $removed = (array) $rows[$imageIndex];
            $path = $this->certificates->normalizeCertificateObjectPath(trim((string) ($removed['path'] ?? '')));
            $prefix = 'orders/'.$order->id.'/';

            unset($rows[$imageIndex]);
            $merged = array_values($rows);

            $order->setAttribute('lead_images_json', $merged);
            $order->save();

            if ($path !== '' && str_starts_with($path, $prefix) && str_contains($path, '-lead-')) {
                try {
                    Storage::disk($this->certificates->certificateDisk())->delete($path);
                } catch (\Throwable $e) {
                    report($e);
                }
            }

            $order->refresh();

            return ['merged' => $merged, 'order' => $order];
        });
    }

    /**
     * @return array<int, UploadedFile>
     */
    public function collectUploadedFiles(Request $request): array
    {
        $direct = $request->file('lead_images');
        if ($direct !== null) {
            return is_array($direct) ? array_values(array_filter($direct)) : [$direct];
        }

        $out = [];
        foreach ($request->allFiles() as $key => $file) {
            if (! is_string($key) || ! str_starts_with($key, 'lead_images')) {
                continue;
            }
            if ($file instanceof UploadedFile) {
                $out[] = $file;
            } elseif (is_array($file)) {
                foreach ($file as $nested) {
                    if ($nested instanceof UploadedFile) {
                        $out[] = $nested;
                    }
                }
            }
        }

        return array_values(array_filter($out));
    }

    /**
     * @param  array<int, UploadedFile>  $files
     * @return array<int, array{name: string, path: string, url: ?string}>
     */
    public function storeUploadedFiles(ErpOrder $order, array $files): array
    {
        $disk = $this->certificates->certificateDisk();
        $uploaded = [];
        $seenBatchKeys = [];
        foreach ($files as $file) {
            $originalName = (string) $file->getClientOriginalName();
            $batchKey = strtolower($originalName).'|'.$file->getSize();
            if (isset($seenBatchKeys[$batchKey])) {
                continue;
            }
            $seenBatchKeys[$batchKey] = true;

            $safeName = Str::random(8).'-lead-'.preg_replace('/[^A-Za-z0-9._-]/', '_', $originalName);
            $path = $file->storeAs('orders/'.$order->id, $safeName, $disk);
            $path = $this->certificates->normalizeCertificateObjectPath($path);

            $uploaded[] = [
                'name' => $originalName !== '' ? $originalName : basename($path),
                'path' => $path,
                'url' => null,
            ];
        }

        return $uploaded;
    }

    public function accessibleImageUrl(string $path, string $filename, bool $asAttachment): string
    {
        $path = $this->certificates->normalizeCertificateObjectPath($path);
        if ($path === '') {
            throw new RuntimeException('Lead image path is empty.');
        }
        $disk = Storage::disk($this->certificates->certificateDisk());

        $safeFilename = str_replace(["\r", "\n", '"'], '', $filename);
        if ($safeFilename === '') {
            $safeFilename = 'photo.jpg';
        }

        $disposition = ($asAttachment ? 'attachment' : 'inline').'; filename="'.$safeFilename.'"';

        if (! $disk->providesTemporaryUrls()) {
            throw new RuntimeException(
                'Lead image storage must be S3 with temporary URLs (configure AWS_* and erp_certificates disk).',
            );
        }

        $contentType = $this->contentTypeForFilename($safeFilename);
        $minutes = max(1, (int) env('AWS_CERTIFICATES_SIGNED_URL_MINUTES', 60));

        return $disk->temporaryUrl(
            $path,
            now()->addMinutes($minutes),
            [
                'ResponseContentDisposition' => $disposition,
                'ResponseContentType' => $contentType,
            ]
        );
    }
}
