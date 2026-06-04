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
 * Device-line photos live in inventory_detail.devices[].summary.pictures (S3, same disk as certificates).
 */
class OrderSummaryPhotoService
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
     * @return array{device_index: int, summary: array<string, mixed>}
     */
    public function resolveSummaryRow(ErpOrder $order, string $serialNumber, string $orderId): array
    {
        $serial = strtolower(trim($serialNumber));
        $orderIdKey = strtolower(trim($orderId));
        if ($serial === '' && $orderIdKey === '') {
            throw new RuntimeException('serial_number or order_id is required to identify the row.');
        }

        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);

        foreach ($devices as $index => $device) {
            if (! is_array($device)) {
                continue;
            }
            $summary = (array) ($device['summary'] ?? []);
            $summarySerial = strtolower(trim((string) ($summary['serial_number'] ?? '')));
            $summaryOrderId = strtolower(trim((string) ($summary['order_id'] ?? '')));
            if ($serial !== '' && $summarySerial === $serial) {
                return ['device_index' => (int) $index, 'summary' => $summary];
            }
            if ($orderIdKey !== '' && $summaryOrderId !== '' && (
                $summaryOrderId === $orderIdKey
                || str_ends_with($summaryOrderId, $orderIdKey)
                || str_ends_with($orderIdKey, $summaryOrderId)
            )) {
                return ['device_index' => (int) $index, 'summary' => $summary];
            }
        }

        throw new RuntimeException('Could not find a matching summary row for this device.');
    }

    /**
     * @param  array<int, array{name: string, size: int}>  $filesMeta
     * @return array<int, array{path: string, url: string, headers: array<string, string>}>
     */
    public function presignPhotoUploads(ErpOrder $order, array $filesMeta): array
    {
        if (! $this->supportsDirectUpload()) {
            throw new RuntimeException('Direct summary photo upload requires the erp_certificates S3 disk.');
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
            $safeName = Str::random(8).'-summary-'.preg_replace('/[^A-Za-z0-9._-]/', '_', basename($originalName));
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
     * @param  array<int, array{name: string, path: string, url: ?string}>  $newRows
     * @return array{merged: array<int, array<string, mixed>>, order: ErpOrder}
     */
    public function appendPhotosToRow(
        ErpOrder $order,
        string $serialNumber,
        string $orderId,
        array $newRows,
    ): array {
        return DB::transaction(function () use ($order, $serialNumber, $orderId, $newRows) {
            $order->refresh();
            $resolved = $this->resolveSummaryRow($order, $serialNumber, $orderId);
            $deviceIndex = $resolved['device_index'];
            $summary = $resolved['summary'];
            $existing = $this->normalizePhotos((array) ($summary['pictures'] ?? []));
            $merged = $this->certificates->mergeAppendedRows($existing, $newRows);

            $order = $this->writePicturesAtIndex($order, $deviceIndex, $merged);

            return ['merged' => $merged, 'order' => $order];
        });
    }

    /**
     * @return array{merged: array<int, array<string, mixed>>, order: ErpOrder}
     */
    public function removePhotoAtIndex(
        ErpOrder $order,
        string $serialNumber,
        string $orderId,
        int $photoIndex,
    ): array {
        if ($photoIndex < 0) {
            throw new RuntimeException('Summary photo not found.');
        }

        return DB::transaction(function () use ($order, $serialNumber, $orderId, $photoIndex) {
            $order->refresh();
            $resolved = $this->resolveSummaryRow($order, $serialNumber, $orderId);
            $deviceIndex = $resolved['device_index'];
            $summary = $resolved['summary'];
            $rows = array_values($this->normalizePhotos((array) ($summary['pictures'] ?? [])));
            if (! array_key_exists($photoIndex, $rows)) {
                throw new RuntimeException('Summary photo not found.');
            }

            $removed = (array) $rows[$photoIndex];
            $path = $this->certificates->normalizeCertificateObjectPath(trim((string) ($removed['path'] ?? '')));
            $prefix = 'orders/'.$order->id.'/';

            unset($rows[$photoIndex]);
            $merged = array_values($rows);

            $order = $this->writePicturesAtIndex($order, $deviceIndex, $merged);

            if ($path !== '' && str_starts_with($path, $prefix) && str_contains($path, '-summary-')) {
                try {
                    Storage::disk($this->certificates->certificateDisk())->delete($path);
                } catch (\Throwable $e) {
                    report($e);
                }
            }

            return ['merged' => $merged, 'order' => $order];
        });
    }

    public function accessiblePhotoUrl(string $path, string $filename, bool $asAttachment): string
    {
        $path = $this->certificates->normalizeCertificateObjectPath($path);
        if ($path === '') {
            throw new RuntimeException('Summary photo path is empty.');
        }
        $disk = Storage::disk($this->certificates->certificateDisk());

        $safeFilename = str_replace(["\r", "\n", '"'], '', $filename);
        if ($safeFilename === '') {
            $safeFilename = 'photo.jpg';
        }

        $disposition = ($asAttachment ? 'attachment' : 'inline').'; filename="'.$safeFilename.'"';

        if (! $disk->providesTemporaryUrls()) {
            throw new RuntimeException(
                'Summary photo storage must be S3 with temporary URLs (configure AWS_* and erp_certificates disk).',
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

    /**
     * Store images on the certificates disk with a -summary- key segment (same as presign).
     *
     * @param  array<int, UploadedFile>  $files
     * @return array<int, array{name: string, path: string, url: ?string}>
     */
    public function storeUploadedFiles(ErpOrder $order, array $files): array
    {
        $disk = $this->certificates->certificateDisk();
        $uploaded = [];
        /** @var array<string, true> */
        $seenBatchKeys = [];
        foreach ($files as $file) {
            if (! $file instanceof UploadedFile) {
                continue;
            }
            $originalName = (string) $file->getClientOriginalName();
            $batchKey = strtolower($originalName).'|'.$file->getSize();
            if (isset($seenBatchKeys[$batchKey])) {
                continue;
            }
            $seenBatchKeys[$batchKey] = true;

            $safeName = Str::random(8).'-summary-'.preg_replace('/[^A-Za-z0-9._-]/', '_', basename($originalName));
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

    /**
     * @return array<int, UploadedFile>
     */
    public function collectUploadedFiles(Request $request): array
    {
        $direct = $request->file('summary_photos');
        if ($direct !== null) {
            return is_array($direct) ? array_values(array_filter($direct)) : [$direct];
        }

        $out = [];
        foreach ($request->allFiles() as $key => $file) {
            if (! is_string($key) || ! str_starts_with($key, 'summary_photos')) {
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
     * @param  array<int, array<string, mixed>>  $pictures
     */
    private function writePicturesAtIndex(ErpOrder $order, int $deviceIndex, array $pictures): ErpOrder
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $inventoryDetail = (array) ($payload['inventory_detail'] ?? []);
        $devices = (array) ($inventoryDetail['devices'] ?? []);
        if (! array_key_exists($deviceIndex, $devices) || ! is_array($devices[$deviceIndex])) {
            throw new RuntimeException('Summary row no longer exists on this order.');
        }
        $summary = (array) ($devices[$deviceIndex]['summary'] ?? []);
        $summary['pictures'] = $this->normalizePhotos($pictures);
        $devices[$deviceIndex]['summary'] = $summary;
        $inventoryDetail['devices'] = $devices;
        if (($inventoryDetail['devices'] ?? []) !== []) {
            $inventoryDetail['summary'] = (array) ($devices[0]['summary'] ?? ($inventoryDetail['summary'] ?? []));
        }
        $payload['inventory_detail'] = $inventoryDetail;
        $order->update(['crm_payload_json' => $payload]);
        $order->refresh();

        return $order;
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
}
