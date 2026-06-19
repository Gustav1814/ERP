<?php

namespace App\Support;

use App\Models\Crm\ErpOrder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class MarketplaceServiceExclusion
{
    public const LAPTOP_PHYSICAL_DESTRUCTION_SERVICE = 'Laptop Physical Destruction';

    public const NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE = 'Networking Device Physical Destruction';

    public static function orderHasService(ErpOrder $order, string $serviceName): bool
    {
        $payload = (array) ($order->crm_payload_json ?? []);
        $manual = (array) ($payload['manual'] ?? []);
        $services = (array) ($manual['services'] ?? []);

        foreach ($services as $service) {
            if (strcasecmp(trim((string) $service), $serviceName) === 0) {
                return true;
            }
        }

        return false;
    }

    public static function isLaptopInventoryType(?string $value): bool
    {
        $normalized = strtolower(trim((string) $value));
        if ($normalized === '') {
            return false;
        }

        return $normalized === 'laptop' || str_contains($normalized, 'laptop');
    }

    public static function isNonDataBearing(?string $dataClassification): bool
    {
        return strtolower(trim((string) $dataClassification)) === 'non_data_bearing';
    }

    public static function dataClassificationForDeviceType(?string $deviceType): string
    {
        $key = mb_strtolower(trim((string) $deviceType));
        if ($key === '' || ! Schema::hasTable('inventory_types')) {
            return 'non_data_bearing';
        }

        $classification = DB::table('inventory_types')
            ->whereNull('deleted_at')
            ->whereRaw('LOWER(TRIM(name)) = ?', [$key])
            ->value('data_classification');

        return is_string($classification) && $classification !== ''
            ? $classification
            : 'non_data_bearing';
    }

    public static function resolveRowDataClassification(
        ?string $deviceType,
        ?string $inventoryType = null,
        ?string $dataClassification = null,
    ): string {
        if (is_string($dataClassification) && trim($dataClassification) !== '') {
            return trim($dataClassification);
        }

        $type = trim((string) ($deviceType ?? $inventoryType ?? ''));

        return self::dataClassificationForDeviceType($type);
    }

    public static function rowExcludedFromMarketplace(
        ErpOrder $order,
        ?string $deviceType,
        ?string $inventoryType = null,
        ?string $dataClassification = null,
    ): bool {
        if (
            self::orderHasService($order, self::LAPTOP_PHYSICAL_DESTRUCTION_SERVICE)
            && self::isLaptopInventoryType(trim((string) ($deviceType ?? $inventoryType ?? '')))
        ) {
            return true;
        }

        if (
            self::orderHasService($order, self::NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE)
            && self::isNonDataBearing(self::resolveRowDataClassification($deviceType, $inventoryType, $dataClassification))
        ) {
            return true;
        }

        return false;
    }

    public static function applyDevicesPageExclusions($query): void
    {
        if (! Schema::hasTable('erp_order_manual_services')) {
            return;
        }

        $query->whereNot(function ($builder) {
            $builder
                ->where('rows.data_classification', 'non_data_bearing')
                ->whereExists(function ($subquery) {
                    $subquery
                        ->select(DB::raw(1))
                        ->from('erp_order_manual_services as services')
                        ->whereColumn('services.erp_order_id', 'rows.erp_order_id')
                        ->where('services.service_type', 'service')
                        ->where('services.service_name', self::NETWORKING_DEVICE_PHYSICAL_DESTRUCTION_SERVICE);
                });
        });
    }
}
