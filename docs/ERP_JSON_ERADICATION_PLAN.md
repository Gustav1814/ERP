# ERP JSON Eradication Plan

Goal: move ERP order data out of JSON columns into relational tables without data loss or functional regression.

## Current Safe State

The first migration is additive only:

- Existing JSON columns stay untouched so the ERP keeps working.
- New relational tables hold manual services, inventory detail, summary table rows, rough/simple summaries, certificates, pickup photos, attachments, status tracks, marketplace row fields, and scalar legacy payload attributes.
- `erp_order_flat_payloads` is the editable one-row-per-order header table for source/order/company/schedule/address/manual metadata. This is the normal editing surface instead of the scalar attribute table.
- `erp:sync-order-relational` can be re-run safely; it replaces rows for each order from the current source data.
- `ErpOrder::saved` now keeps both the existing JSON indexes and the new relational tables in sync for future order saves.

## Local / Live Rollout

1. Take a full database backup first.
2. Deploy the additive migration and code.
3. Run:

```bash
php artisan migrate
php artisan erp:sync-order-relational --counts
```

4. Compare normalized counts against the current ERP JSON data.
5. Keep the app running in compatibility mode while each feature is switched from JSON reads to relational reads.
6. Switch write paths from JSON mutation to relational tables, with a temporary compatibility serializer only for old frontend/API payloads.
7. After all screens, reports, uploads, marketplace actions, and sync services read/write relational tables, run a final parity check.
8. Drop `crm_payload_json`, `statuses`, `current_statuses`, `pickup_photos_json`, and `attachments_json` only after the final release has run cleanly.

## New Commands

```bash
php artisan erp:sync-order-relational
php artisan erp:sync-order-relational --counts
php artisan erp:sync-order-relational --order-id=123
```

## Next Code Phase

Replace JSON reads in this order:

1. Devices and summary-table reports: read `erp_order_inventory_summary_rows`.
2. Order inventory panel: read/write `erp_order_inventory_details`, `erp_order_inventory_summary_rows`, `erp_order_rough_summary_lines`, and `erp_order_simple_summary_rows`.
3. Certificates, pickup photos, and summary row pictures: read/write the media tables.
4. Services and workflow statuses: read/write manual service and status-track tables.
5. Marketplace actions: update row-level marketplace columns and adjustment rows directly.
6. Reporting engine: source all dimensions/measures from relational API fields.

The legacy scalar attribute table is only a no-loss bridge for old payload fields. It is not the normal editing surface. Any field that is actively used by the ERP should be promoted into a first-class flat table/column before JSON columns are removed.
