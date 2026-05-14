<?php

namespace App\Services\Crm;

use App\Models\Crm\ErpOrder;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Pickup photos are ERP-only ({@see ErpOrder::$pickup_photos_json}), not CRM `inventory_detail`.
 * Stored on the same S3 disk as certificates ({@see OrderCertificateService::certificateDisk()}), keyed under
 * `orders/{id}/` with filenames containing "-pickup-". {@see OrderCertificateService::normalizeCertificates()} strips
 * `url` when an `orders/...` path is present so clients use presigned GETs ({@see self::accessiblePhotoUrl()}) only.
 */
class OrderPickupPhotoService
{
    public function __construct(
        private readonly OrderCertificateService $certificates,
    ) {}

    public function supportsDirectUpload(): bool
    {
        return $this->certificates->supportsDirectUpload();
    }

    public function normalizePhotos(array $items): array
    {
        return $this->certificates->normalizeCertificates($items);
    }

    public function photoExists(string $path): bool
    {
        return $this->certificates->certificateExists($path);
    }

    /**
     * @param  array<int, array{name: string, size: int}>  $filesMeta
     * @return array<int, array{path: string, url: string, headers: array<string, string>}>
     */
    public function presignPhotoUploads(ErpOrder $order, array $filesMeta): array
    {
        if (! $this->supportsDirectUpload()) {
            throw new RuntimeException('Direct pickup photo upload requires the erp_certificates S3 disk.');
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
            $safeName = Str::random(8).'-pickup-'.preg_replace('/[^A-Za-z0-9._-]/', '_', basename($originalName));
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
    public function persistNewPhotoRows(ErpOrder $order, array $newRows): array
    {
        return DB::transaction(function () use ($order, $newRows) {
            $order->refresh();
            $existingRaw = (array) ($order->pickup_photos_json ?? []);
            $merged = $this->certificates->mergeAppendedRows($existingRaw, $newRows);
            $order->update(['pickup_photos_json' => $merged]);
            $order->refresh();

            return ['merged' => $merged, 'order' => $order];
        });
    }

    /**
     * Remove one pickup photo row by index (0-based), update DB, and best-effort delete the S3 object.
     *
     * @return array{merged: array<int, array<string, mixed>>, order: ErpOrder}
     */
    public function removePhotoAtIndex(ErpOrder $order, int $photoIndex): array
    {
        if ($photoIndex < 0) {
            throw new RuntimeException('Pickup photo not found.');
        }

        return DB::transaction(function () use ($order, $photoIndex) {
            $order->refresh();
            $rows = array_values($this->normalizePhotos((array) ($order->pickup_photos_json ?? [])));
            if (! array_key_exists($photoIndex, $rows)) {
                throw new RuntimeException('Pickup photo not found.');
            }

            $removed = (array) $rows[$photoIndex];
            $path = $this->certificates->normalizeCertificateObjectPath(trim((string) ($removed['path'] ?? '')));
            $prefix = 'orders/'.$order->id.'/';

            unset($rows[$photoIndex]);
            $merged = array_values($rows);

            $order->update(['pickup_photos_json' => $merged]);

            if ($path !== '' && str_starts_with($path, $prefix) && str_contains($path, '-pickup-')) {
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
        $direct = $request->file('pickup_photos');
        if ($direct !== null) {
            return is_array($direct) ? array_values(array_filter($direct)) : [$direct];
        }

        $out = [];
        foreach ($request->allFiles() as $key => $file) {
            if (! is_string($key) || ! str_starts_with($key, 'pickup_photos')) {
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
        return $this->certificates->storeUploadedFiles($order, $files);
    }

    /**
     * @throws RuntimeException
     */
    public function accessiblePhotoUrl(string $path, string $filename, bool $asAttachment): string
    {
        $path = $this->certificates->normalizeCertificateObjectPath($path);
        if ($path === '') {
            throw new RuntimeException('Pickup photo path is empty.');
        }
        $disk = Storage::disk($this->certificates->certificateDisk());

        $safeFilename = str_replace(["\r", "\n", '"'], '', $filename);
        if ($safeFilename === '') {
            $safeFilename = 'photo.jpg';
        }

        $disposition = ($asAttachment ? 'attachment' : 'inline').'; filename="'.$safeFilename.'"';

        if (! $disk->providesTemporaryUrls()) {
            throw new RuntimeException(
                'Pickup photo storage must be S3 with temporary URLs (configure AWS_* and erp_certificates disk).',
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
