<?php

namespace App\Services\Notifications;

final class NotificationScenarioSlugs
{
    public const RETURN_ADDED = 'return_added';

    public const NEW_PICKUP_ADDED = 'new_pickup_added';

    public const NEW_ERP_ORDER_ADDED = 'new_erp_order_added';

    public const SORTING_COMPLETE_SERIALIZATION = 'sorting_complete_serialization';

    public const DOCK_SORTING_PENDING_SLA = 'dock_sorting_pending_sla';

    public const DOCK_SORTING_IN_PROGRESS_SLA = 'dock_sorting_in_progress_sla';

    public const ITAD_SERIALIZATION_PENDING_SLA = 'itad_serialization_pending_sla';

    public const ITAD_SERIALIZATION_IN_PROGRESS_SLA = 'itad_serialization_in_progress_sla';

    public const DATA_BEARING_PENDING_INSPECTION = 'data_bearing_pending_inspection';

    public const MARKETPLACE_ITEM_UNLISTED = 'marketplace_item_unlisted';
}
