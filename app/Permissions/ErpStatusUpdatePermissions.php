<?php

namespace App\Permissions;

/** Per-leaf workflow status update permissions (inbound + ITAD queue pages). */
final class ErpStatusUpdatePermissions
{
    public const ALL = [
        'inbound.dock_received.update',
        'inbound.pending.update',
        'inbound.sorting_in_progress.update',
        'inbound.sorting_complete.update',
        'itad.serialization.update',
        'itad.data_wipe.update',
        'itad.physical_destruction.update',
        'itad.buyback.update',
    ];

    /** Middleware string: orders.edit OR any leaf status-update permission. */
    public static function orderPatchMiddleware(): string
    {
        return 'permission:orders.edit|'.implode('|', self::ALL).',sanctum';
    }
}
