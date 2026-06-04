# Dynamic BI Reporting and Drag-and-Drop Builder Analysis

## Executive verdict

The ERP has enough reusable UI, authentication, permissions, and operational data to support a native business-intelligence module, but it does **not** currently have a reporting architecture.

The recommended direction is:

1. Preserve the existing operational write model.
2. Add normalized reporting read models for device, service, rough-summary, and status-transition facts.
3. Define a governed semantic catalog of approved dimensions, measures, joins, filters, and permissions.
4. Compile report definitions into server-side queries. Never accept SQL, table names, or column expressions from the browser.
5. Build the drag-and-drop report and dashboard designer on top of that semantic catalog.
6. Move large exports, refreshes, and scheduled reports to a real queue worker.

"Drag and drop everything" should mean every **approved semantic field, measure, filter, visualization, and layout widget**. It should not mean arbitrary access to every physical table or unrestricted joins, because that would create security, correctness, and performance problems.

## Current architecture

### Technology stack

| Layer | Current implementation |
|---|---|
| Backend | Laravel 10.50, PHP 8.5 |
| Database | MySQL 8.4 |
| Authentication | Laravel Sanctum |
| Authorization | Spatie Laravel Permission |
| Frontend | React 19, TypeScript/JavaScript, Vite 6, Tailwind 4 |
| Charts | Recharts 3 |
| Background jobs | Laravel queue configured as `sync` |
| Cache | File cache |
| Scheduler | No scheduled jobs |
| Tests | Two example PHP tests and one frontend utility test |

### Operational data flow

```text
CRM intake / manual ERP input
        |
        v
Laravel controllers and services
        |
        +--> relational company/order columns
        |
        +--> rich order state in erp_orders.crm_payload_json
        |
        +--> activity_logs
        v
GET /api/v1/crm/companies?all=1
        |
        v
Entire company/order graph in React context
        |
        v
Client-side filters, KPIs, queues, charts, and pagination
```

The browser currently acts as the reporting engine for most operational screens.

## Data inventory and reporting grains

The report builder must make grain explicit. Mixing order-level values with device-level rows without grain rules will produce incorrect totals.

| Business grain | Current source | Readiness |
|---|---|---|
| Company | `companies` | Good relational base |
| Company address | `company_addresses` | Good relational base |
| Company contact | `company_users` | Good relational base, contains PII |
| Order | `erp_orders` | Relational base plus important JSON fields |
| Device / serialized asset | `crm_payload_json.inventory_detail.devices[]` | Main blocker: JSON-only in active data |
| Simple summary line | `crm_payload_json.inventory_detail.simple_summary[]` | JSON-only |
| Rough summary line | `crm_payload_json.inventory_detail.rough_summary.lines[]` | JSON-only |
| Selected service | `crm_payload_json.manual.services[]` | JSON-only many-to-many |
| Serialization service | `crm_payload_json.manual.serialization_services[]` | JSON-only many-to-many |
| Current workflow track | `erp_orders.current_statuses` | JSON snapshot |
| Workflow transition | `activity_logs` plus partial payload snapshots | Not modeled as a reporting fact |
| Audit event | `activity_logs` | Relational, server-filtered, useful pattern |
| Marketplace detail | Mostly device summary JSON | JSON-only in active data |
| Settings dimensions | service, inventory type, account manager, next-step, and PK-status tables | Good dimension candidates |

### Current database snapshot

The local database inspected on June 4, 2026 contains:

| Metric | Value |
|---|---:|
| Companies | 147 |
| Orders | 172 |
| Orders with CRM payload JSON | 167 |
| Device rows inside JSON | 3,514 |
| Rows in `erp_order_details` | 0 |
| Activity logs | 542 |
| Average order payload size | about 13 KB |
| Largest order payload | about 137 KB |
| Fully serialized company/order graph | about 2.4 MB |

The small order count currently hides the cost of the architecture. The response size and client-side work will grow roughly with every company, order, nested address/contact, and device payload.

## Existing reporting capabilities worth reusing

### Frontend

- `Recharts` already renders area, bar, line, and pie charts.
- Dashboard KPI cards, chart tooltips, table shells, pagination, date controls, and theme-aware visual components already exist.
- `SummaryTableColumnMenu` provides user-selectable columns.
- Summary rows support multi-column sorting.
- Orders, companies, and activity logs already demonstrate filtering patterns.
- `EventManager` demonstrates native browser drag-and-drop handling.
- CSV import and browser-generated CSV templates provide useful parsing/download patterns.
- Vite already splits chart and major page bundles.

### Backend

- Sanctum and Spatie permissions provide a strong base for report permissions.
- `ActivityLogsController` is the closest current example of a server-side filtered and paginated reporting endpoint.
- `ActivityLogger` can audit report creation, execution, sharing, exporting, and scheduling.
- Laravel query builder, validation, resources, jobs, and policies can support a safe report query layer.
- MySQL 8.4 can help with JSON extraction and backfills, although recurring BI queries should not depend on scanning nested JSON.

## Major gaps and risks

### 1. Rich facts are stored in nested JSON

The most valuable reportable facts are the 3,514 device rows and their summary fields, but active data is stored under `crm_payload_json.inventory_detail.devices[]`. The nominal relational table `erp_order_details` has no active rows.

Consequences:

- Dynamic grouping and aggregation require JSON scans or application-side loops.
- Indexing individual device fields is difficult.
- Joins, distinct dropdown values, and large exports become expensive.
- There are overlapping representations: order columns, JSON summaries, and `erp_order_details`.
- A report can silently double-count if it joins order-level measures to device-level rows.

### 2. There is no reporting API or semantic layer

No current endpoint supports a general combination of:

- dimensions
- measures
- grouping
- aggregate functions
- dynamic filters
- sorting
- chart-ready series
- report definitions
- saved dashboards
- exports

The current API mainly serves CRUD and operational pages.

### 3. Reporting is performed in the browser

`CompaniesSyncProvider` always requests `/api/v1/crm/companies?all=1`, loads the entire nested graph, and polls every 45 seconds. Dashboard and order KPIs then flatten, filter, group, sort, and paginate in React.

Consequences:

- Response payload and memory usage increase continuously.
- Every client repeats the same computations.
- Server-side permission and row-scope logic cannot be applied precisely to aggregate results.
- Reports cannot safely scale to large datasets.
- Polling reloads much more data than a dashboard needs.

### 4. BI-specific authorization does not exist

Current permissions are page and action oriented, such as `orders.view`, `companies.view`, and section edit permissions. A BI layer also needs:

- report builder access
- report viewer access
- export permission
- schedule permission
- sharing/administration permission
- dataset access
- field-level access for PII and financial values
- optional row-level scope

Frontend permissions stored in local storage are useful for presentation only. Every report query must enforce authorization again on the server.

### 5. Current indexes do not support analytics

`erp_orders` lacks indexes for common analytical filters such as:

- `status`
- `pickup_date`
- `start_date`
- `created_at`
- `updated_at`
- `company_id, pickup_date`
- `company_id, status`

Workflow track values, services, account manager, delivered date, and device fields are inside JSON and have no practical reporting indexes.

### 6. Heavy work would block web requests

The queue driver is `sync`, cache is file-based, and there are no scheduled jobs. Large report exports, read-model refreshes, scheduled delivery, and expensive report runs would execute inside a web request unless infrastructure is changed.

### 7. Historical metrics are incomplete

`current_statuses` stores the current state. `current_status_activity` stores only the most recent update per track. `activity_logs` records some transitions, but there is no dedicated status-transition fact with reliable entered/exited timestamps and duration.

Metrics such as average processing time, stage duration, SLA compliance, throughput by completion date, and historical backlog require a transition/event model.

### 8. Some existing visual trends are presentation approximations

Several dashboard series are computed client-side. The order-pipeline chart currently assigns the same order count to received, validated, and committed. Some queue sparkline series are generated from formulas rather than historical facts.

A BI module must label every metric clearly and calculate it from governed definitions.

### 9. Maintainability and test coverage

The largest related files are:

- `OrderInventoryDetailPanel.tsx`: about 7,932 lines
- `OrderIngestController.php`: about 2,289 lines
- `OrdersPage.tsx`: about 1,805 lines
- `CompaniesPage.tsx`: about 2,041 lines
- `App.jsx`: about 1,302 lines

The BI builder should be isolated in dedicated backend services and frontend feature modules. It should not be added to these monoliths.

## Recommended target architecture

```text
Operational write model
  companies, erp_orders, crm_payload_json, activity_logs
        |
        | transactional projector + repair/backfill command
        v
Reporting read model
  fact_orders
  fact_order_devices
  bridge_order_services
  fact_order_status_transitions
  fact_rough_summary_lines
  dimensions
        |
        v
Semantic catalog
  approved fields, types, grains, joins, measures,
  filter operators, permissions, formatting
        |
        v
Validated report definition
        |
        v
Server-side query compiler
        |
        +--> paginated table result
        +--> chart series
        +--> distinct filter options
        +--> queued CSV/XLSX/PDF export
        +--> cache
```

### Reporting read model

Use the same MySQL database initially, with dedicated reporting tables. This is simpler than introducing a separate warehouse immediately and is sufficient for the current volume.

Suggested tables:

| Table | Purpose |
|---|---|
| `report_order_facts` | One row per order with frequently queried order and extracted JSON values |
| `report_order_device_facts` | One row per device/unit from `inventory_detail.devices[]` |
| `report_order_simple_summary_facts` | One row per simple summary line |
| `report_order_rough_summary_facts` | One row per rough summary line |
| `report_order_service_bridge` | One row per selected service per order |
| `report_order_status_transitions` | One row per status-track transition |
| `report_definitions` | Saved report query/configuration |
| `report_dashboards` | Saved dashboard metadata |
| `report_dashboard_widgets` | Widget layout and report binding |
| `report_runs` | Execution audit, duration, status, and row count |
| `report_exports` | Queued export state and file metadata |

The reporting facts should include source timestamps and a projection version so they can be rebuilt safely.

### Projection strategy

1. Update reporting facts after successful order ingest/update transactions.
2. Add an idempotent command to backfill/rebuild facts from existing operational records.
3. Queue projection repairs and large rebuilds.
4. Record projection failures without breaking operational writes.
5. Periodically reconcile facts against source record timestamps.

Do not make `erp_order_details` the reporting fact without first resolving its meaning. It currently represents a different legacy/manual `devices` payload and does not mirror `inventory_detail.devices[]`.

### Semantic catalog

The semantic catalog is the contract between drag-and-drop UI and query compiler. Each field should declare:

```json
{
  "id": "orders.pickup_date",
  "dataset": "orders",
  "label": "Pickup date",
  "kind": "dimension",
  "data_type": "date",
  "grain": "order",
  "allowed_operators": ["between", "before", "after", "is_null"],
  "groupable": true,
  "sortable": true,
  "permission": "reports.dataset.orders.view"
}
```

Measures should be predefined or built from tightly controlled functions:

- count
- distinct count
- sum
- average
- minimum
- maximum
- percentages using approved numerator/denominator measures
- date difference for approved timestamp pairs

Do not allow raw SQL expressions in saved report definitions.

## Drag-and-drop builder design

### Builder surfaces

| Surface | Drag/drop behavior |
|---|---|
| Data source | Select one governed primary dataset |
| Field catalog | Search and drag dimensions/measures |
| Rows / group-by | Drop dimensions to define grouping |
| Values | Drop measures and select allowed aggregation |
| Filters | Drop fields, choose operator, enter/select value |
| Columns / pivot | Optional pivot dimensions with limits |
| Sort | Reorder sort priority and direction |
| Visualization | Drop/assign X axis, Y series, category, and tooltip fields |
| Canvas | Resize and reorder table, KPI, chart, text, and filter widgets |

Recommended frontend feature boundary:

```text
frontend/src/features/reporting/
  api/
  builder/
  catalog/
  filters/
  visualizations/
  dashboard/
  types/
```

Use a dedicated accessible drag-and-drop library for the builder. The existing native calendar drag/drop proves browser support, but it is not enough for keyboard-accessible sortable palettes, nested drop zones, collision handling, and dashboard resizing.

### Dynamic dropdown filters

Dynamic dropdowns should come from a dedicated endpoint:

```http
POST /api/v1/reports/filter-options
```

Request:

```json
{
  "dataset": "order_devices",
  "field": "devices.device_type",
  "search": "lap",
  "depends_on": [
    {"field": "orders.company_id", "operator": "in", "value": [12, 19]}
  ],
  "limit": 50
}
```

The server must:

- validate the dataset and field against the semantic catalog
- apply user permissions and row scope
- apply dependent filters
- return distinct values with optional counts
- support search and pagination
- cache common option requests briefly

This supports cascading filters such as company -> order -> device type -> model.

### Saved report definition

Store a versioned JSON definition, not generated SQL:

```json
{
  "version": 1,
  "dataset": "order_devices",
  "fields": [
    {"id": "companies.name", "role": "dimension"},
    {"id": "devices.device_type", "role": "dimension"},
    {"id": "devices.count", "role": "measure", "aggregate": "count"}
  ],
  "filters": [
    {"id": "orders.pickup_date", "operator": "between", "value": ["2026-01-01", "2026-12-31"]}
  ],
  "sort": [
    {"id": "devices.count", "direction": "desc"}
  ],
  "visualization": {
    "type": "bar",
    "x": "devices.device_type",
    "y": ["devices.count"]
  }
}
```

## Backend API shape

Suggested endpoints:

```text
GET    /api/v1/reports/catalog
POST   /api/v1/reports/preview
POST   /api/v1/reports/query
POST   /api/v1/reports/filter-options
GET    /api/v1/reports
POST   /api/v1/reports
GET    /api/v1/reports/{report}
PATCH  /api/v1/reports/{report}
DELETE /api/v1/reports/{report}
POST   /api/v1/reports/{report}/clone
POST   /api/v1/reports/{report}/export
GET    /api/v1/reports/{report}/runs

GET    /api/v1/report-dashboards
POST   /api/v1/report-dashboards
PATCH  /api/v1/report-dashboards/{dashboard}
POST   /api/v1/report-dashboards/{dashboard}/query
```

The query response should include:

- field metadata
- rows or series
- pagination/cursor data
- totals when explicitly requested
- execution duration
- warnings, such as truncation or unsupported null values
- report/read-model version

### Query compiler safeguards

Every query must enforce:

- allowlisted datasets, fields, joins, aggregates, and operators
- dataset and field permissions
- row-level scope
- maximum selected fields
- maximum grouping/pivot cardinality
- maximum preview and interactive row counts
- maximum date range where appropriate
- query timeout
- parameter binding
- deterministic pagination
- export row limits
- audit logging

The browser should never submit SQL identifiers or SQL fragments.

## Authorization model

Add permissions such as:

```text
reports.view
reports.build
reports.manage
reports.export
reports.schedule
reports.share
reports.dataset.companies.view
reports.dataset.orders.view
reports.dataset.devices.view
reports.dataset.financials.view
reports.field.pii.view
reports.field.audit_sensitive.view
```

Recommended sharing modes:

- private
- shared with selected users
- shared with selected roles
- organization-wide, limited by each viewer's dataset/field/row permissions

Saved definitions must not grant access. A viewer should only receive fields and rows they are currently authorized to see.

## Performance and infrastructure

### Required early changes

1. Stop using the full company graph as the data source for BI.
2. Add a server-side order/report query endpoint.
3. Add indexes to reporting facts for common dates, statuses, company, account manager, service, and device type.
4. Configure a real queue backend before enabling large exports or scheduled reports.
5. Use shared cache, preferably Redis, for report result metadata and filter options.
6. Add query execution logging and slow-query monitoring.

### Suggested interactive limits

Initial conservative defaults:

| Limit | Suggested default |
|---|---:|
| Preview rows | 100 |
| Interactive table rows per page | 100 |
| Distinct dropdown options per request | 50 |
| Group/pivot cardinality | 1,000 |
| Synchronous export rows | 5,000 |
| Larger export | Queued |
| Query timeout | 10-15 seconds |

Tune these from observed report-run metrics.

### Read model vs direct JSON queries

MySQL `JSON_TABLE` can accelerate the initial backfill and can support temporary prototypes. It should not be the main interactive reporting path because repeated nested JSON expansion will become expensive and hard to index.

## Implementation phases

### Phase 0: Correctness contracts

- Define business grains and canonical metric definitions.
- Decide canonical source for device facts.
- Define PII/financial field classifications.
- Define order/status/service semantics.
- Add reporting permissions.
- Add feature and query-compiler tests before exposing a builder.

Exit criterion: the team can answer exactly what each dataset row and each measure means.

### Phase 1: Governed order explorer

- Create reporting fact tables and projector/backfill command.
- Add semantic catalog for companies, orders, devices, services, and current statuses.
- Add server-side query, filter-options, and paginated result endpoints.
- Build a table-first report explorer with draggable columns, grouping, filters, sorting, and CSV export.
- Save private report definitions.

Exit criterion: users can build and save accurate order/device tables without loading the full company graph.

### Phase 2: Visual reports and dashboards

- Add KPI, bar, line, area, pie/donut, and stacked chart mappings.
- Add dashboard canvas with draggable/resizable widgets.
- Add global dashboard filters and cascading dropdowns.
- Add sharing by user/role.
- Add report run auditing and result caching.

Exit criterion: users can compose shared dashboards from saved reports with server-enforced access.

### Phase 3: Historical BI and delivery

- Build status-transition facts and stage-duration measures.
- Configure real queue workers and shared cache.
- Add queued CSV/XLSX/PDF exports.
- Add schedules and delivery.
- Add snapshots for historical backlog and SLA trends if required.

Exit criterion: historical workflow and scheduled reporting are reliable and do not block web requests.

### Phase 4: Advanced BI

- Pivot tables and calculated fields using a restricted expression language.
- Drill-through and cross-filtering.
- Dashboard versioning and publishing workflow.
- Materialized aggregates for high-volume reports.
- Read replica or separate warehouse when operational MySQL becomes a bottleneck.

## Recommended first vertical slice

Start with an **Order and Device Explorer**, not a fully free-form dashboard canvas.

It should support:

- datasets: orders and order devices
- fields: company, account manager, order ID, pickup date, workflow status, service, device type, model, serial, wipe date, marketplace status
- measures: order count, distinct company count, device count, estimate value sum, pickup cost sum, total weight sum
- dynamic dropdowns: company, account manager, status, service, device type
- table grouping and sorting
- one bar chart and one KPI visualization
- saved private reports
- CSV export

This slice proves the semantic layer, query compiler, read model, permissions, and drag/drop interaction before dashboard-layout complexity is added.

## Build-vs-embed decision

There are two viable approaches:

| Approach | Strengths | Risks |
|---|---|---|
| Native governed builder | Best ERP integration, permissions, workflow drill-through, and visual consistency | Largest engineering and testing investment |
| Embedded BI platform | Faster broad chart/query capability | Harder permission mapping, workflow integration, theming, and deployment governance |

For this repository, a native governed builder is the better long-term fit because reporting needs are tightly coupled to ERP workflow statuses, JSON-derived device facts, section permissions, and order drill-through. An embedded tool can still be useful for analyst-only exploration after the reporting read model exists.

## Final recommendation

Proceed with the native builder, but treat the semantic/reporting backend as the product foundation and the drag-and-drop UI as its client.

The order of work matters:

```text
canonical facts -> reporting read model -> semantic catalog -> safe query API
-> table report builder -> charts -> dashboard canvas -> schedules/advanced BI
```

Building the dashboard canvas first on top of the current full-graph React context would create attractive but unreliable reports and would need to be replaced once data volume grows.
