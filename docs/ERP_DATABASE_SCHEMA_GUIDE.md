# ERP Database Schema Guide

This guide describes the current JSON-free ERP order schema after the June 2026 migration.

## Final State

ERP order JSON storage has been removed from `erp_orders`.

Removed columns:

- `crm_payload_json`
- `attachments_json`
- `pickup_photos_json`
- `statuses`
- `current_statuses`

Removed transition tables:

- `devices`
- `erp_order_json_indexes`

The API may still return a field named `crm_payload_json` for frontend compatibility, but that payload is rebuilt from relational tables by `OrderRelationalPayloadService`. It is not stored as JSON in the database.

## Main Order Table

### `erp_orders`

One row per ERP order. This table keeps the normal order header fields:

- company/user/address links
- pickup totals and pickup metadata
- source system/order identifiers
- title, equipment, quantity, value, costs
- current display status
- schedule and workflow timestamps
- soft delete timestamp

Use this table for high-level order fields only. Detailed inventory, services, media, statuses, and summary rows live in the child tables below.

## One Row Per Order Payload Tables

### `erp_order_flat_payloads`

One row per ERP order. This is the flat replacement for top-level legacy payload data:

- source fields
- order header snapshot fields
- company/contact snapshot fields
- schedule fields
- pickup/billing address snapshot fields
- manual summary and notes
- manual services text snapshots
- services-selection audit fields

This is the safest table to inspect when you want a one-row view of the order payload.

### `erp_order_manual_details`

One row per ERP order. Stores manual summary/notes and services-selection lock audit.

### `erp_order_inventory_details`

One row per ERP order. Stores inventory-level metadata:

- pickup by
- tracking number
- account manager
- delivered date
- BOL
- summary layout
- summary table lock audit
- rough summary lock audit
- rough summary weight mode

## Repeated Child Tables

### `erp_order_manual_services`

One row per selected manual service.

Important columns:

- `erp_order_id`
- `service_type`
- `service_name`
- `position`

`service_type` separates normal services from serialization services.

### `erp_order_inventory_summary_rows`

One row per saved Summary Table row.

This is the main table behind:

- Summary Table
- Devices page
- Marketplace row workflow
- detailed device reporting

Important columns:

- `source_kind`: usually `summary_table`; legacy fallback rows use `legacy_summary`
- `inventory_type`
- `inventory_number`
- `data_classification`: `data_bearing` or `non_data_bearing`
- device specs: serial, model, processor, GPU, RAM, storage, OS, etc.
- wipe fields
- marketplace fields

The Devices page reads only `source_kind = 'summary_table'` and filters by `data_classification = 'non_data_bearing'`.

### `erp_order_simple_summary_rows`

Rows for simple inventory summary mode.

Important columns:

- `order_number`
- `device_type`
- `data_classification`
- `count`
- `weight_lbs`

### `erp_order_rough_summary_lines`

Rows for Rough Weight Summary.

Important columns:

- `device_type`
- `data_classification`
- `count`
- `weight_lbs`
- `weight_mode`

`weight_mode` is usually `settings` or `manual`.

## Media Tables

### `erp_order_certificates`

One row per certificate file.

### `erp_order_media`

One row per order-level media item.

Important columns:

- `media_type`: for example `pickup_photo` or `attachment`
- `position`
- `name`
- `path`
- `url`

### `erp_order_summary_row_media`

One row per media item attached to a Summary Table row.

### `erp_order_summary_row_marketplace_adjustments`

One row per marketplace adjustment attached to a Summary Table row.

## Status Tables

### `erp_order_status_tracks`

One row per status track for each ERP order.

Important columns:

- `track`
- `status`
- `updated_at_from_payload`
- `updated_by_id`
- `updated_by_name`
- `updated_by_email`

This replaces the old `statuses` and `current_statuses` JSON columns.

## Archive Table

### `erp_order_payload_attributes`

Legacy scalar archive of old payload paths and values.

This table exists for no-loss auditing and recovery. It is not the normal editing surface. New ERP features should use first-class relational columns/tables instead of this archive.

## Where To Look

For one order header:

- `erp_orders`
- `erp_order_flat_payloads`

For services:

- `erp_order_manual_details`
- `erp_order_manual_services`

For pickup/inventory metadata:

- `erp_order_inventory_details`

For Summary Table rows:

- `erp_order_inventory_summary_rows`

For Rough Weight Summary:

- `erp_order_rough_summary_lines`

For certificates/photos/attachments:

- `erp_order_certificates`
- `erp_order_media`
- `erp_order_summary_row_media`

For statuses:

- `erp_order_status_tracks`

For legacy recovery/audit:

- `erp_order_payload_attributes`

## Safety Checks

After deployment or import, run:

```bash
php artisan migrate --force
php artisan erp:check-order-relational
php artisan test
npm --prefix frontend run build
```

The relational checker must show all orders covered by:

- `erp_order_manual_details`
- `erp_order_flat_payloads`
- `erp_order_inventory_details`

## Important Notes

- Do not recreate JSON columns in `erp_orders`.
- Do not recreate the old `devices` table.
- New CRM-to-ERP pushes should write through the relational compatibility layer and normalized tables.
- Seeing `crm_payload_json` in an API response is expected; seeing it as a database column is not.
- If a Devices page row appears in the wrong classification, fix `inventory_types.data_classification` and rerun the classification backfill.
