<?php

namespace App\Enums;

enum ErpOrderStatus: string
{
    case Scheduled = 'scheduled';
    case SerializationPending = 'serialization_pending';
    case SerializationInProgress = 'serialization_in_progress';
    case SerializationCompleted = 'serialization_completed';
    case DataWipeScheduled = 'data_wipe_scheduled';
    case DataWipePending = 'data_wipe_pending';
    case DataWipeInProgress = 'data_wipe_in_progress';
    case DataWipeCompleted = 'data_wipe_completed';
    case PhysicalDestructionScheduled = 'physical_destruction_scheduled';
    case PhysicalDestructionPending = 'physical_destruction_pending';
    case PhysicalDestructionInProgress = 'physical_destruction_in_progress';
    case PhysicalDestructionCompleted = 'physical_destruction_completed';
    case BuybackScheduled = 'buyback_scheduled';
    case BuybackPending = 'buyback_pending';
    case BuybackInProgress = 'buyback_in_progress';
    case BuybackCompleted = 'buyback_completed';

    public static function values(): array
    {
        return array_map(static fn (self $status) => $status->value, self::cases());
    }
}
