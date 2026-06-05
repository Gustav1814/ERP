<?php

namespace App\Casts;

use App\Enums\ErpOrderStatus;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * Tolerates legacy/invalid DB values so order reads do not 500 when a new status
 * exists in code before migrations run on every environment.
 */
class SafeErpOrderStatusCast implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ErpOrderStatus
    {
        if ($value instanceof ErpOrderStatus) {
            return $value;
        }

        $normalized = strtolower(trim((string) $value));

        return ErpOrderStatus::tryFrom($normalized) ?? ErpOrderStatus::Scheduled;
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): string
    {
        if ($value instanceof ErpOrderStatus) {
            return $value->value;
        }

        $normalized = strtolower(trim((string) $value));

        return ErpOrderStatus::tryFrom($normalized)?->value ?? ErpOrderStatus::Scheduled->value;
    }
}
