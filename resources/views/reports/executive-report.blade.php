<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $report['title'] }}</title>
    <style>
        @page { margin: 28px 32px; }
        body { font-family: DejaVu Sans, Arial, sans-serif; color: #0f172a; font-size: 11px; line-height: 1.45; }
        h1 { font-size: 24px; margin: 0 0 6px; }
        h2 { font-size: 16px; margin: 22px 0 8px; color: #0f766e; page-break-after: avoid; }
        h3 { font-size: 12px; margin: 14px 0 6px; color: #334155; }
        .muted { color: #64748b; }
        .cover { border-bottom: 2px solid #0f766e; padding-bottom: 16px; margin-bottom: 18px; }
        .note { background: #f8fafc; border: 1px solid #d9e2ec; padding: 10px; margin: 10px 0 16px; }
        ul { margin: 8px 0 12px 18px; padding: 0; }
        li { margin-bottom: 6px; }
        table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; }
        th, td { border: 1px solid #d9e2ec; padding: 7px 8px; vertical-align: top; }
        th { background: #edf5f2; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.03em; }
        .num { text-align: right; font-weight: bold; }
        .delta-up { color: #15803d; }
        .delta-down { color: #be123c; }
        .kpi-grid { width: 100%; margin: 10px 0 16px; }
        .kpi-grid td { width: 25%; border: 1px solid #d9e2ec; padding: 10px; }
        .kpi-value { font-size: 18px; font-weight: bold; margin-top: 4px; }
        .chart-grid { width: 100%; }
        .chart-grid td { width: 50%; padding: 6px; vertical-align: top; border: none; }
        .chart-box img { width: 100%; max-width: 100%; border: 1px solid #e2e8f0; border-radius: 6px; }
        .chart-title { font-size: 10px; font-weight: bold; color: #475569; margin-bottom: 4px; }
        .page-break { page-break-before: always; }
        .workflow-phase { page-break-after: avoid; margin-top: 18px; }
        .pipeline-table td:first-child { font-weight: 600; }
    </style>
</head>
<body>
    <div class="cover">
        <h1>{{ $report['title'] }}</h1>
        <p class="muted">
            Period: {{ $report['start']->toFormattedDateString() }} to {{ $report['end']->toFormattedDateString() }}
            &nbsp;|&nbsp; Generated: {{ $report['generated_at']->toDayDateTimeString() }}
        </p>
        <p class="note">Executive overview of ERP operations across inbound processing, ITAD, marketplace, and device readiness for the selected reporting window.</p>
    </div>

    <h2>Executive Summary</h2>
    <ul>
        @foreach ($report['insights'] as $insight)
            <li>{{ $insight }}</li>
        @endforeach
    </ul>

    <h3>KPI Scorecard</h3>
    <table>
        <thead>
            <tr>
                <th>Metric</th>
                <th class="num">Current</th>
                <th class="num">Prior period</th>
                <th class="num">Change</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($report['kpis'] as $kpi)
                <tr>
                    <td>{{ $kpi['label'] }}</td>
                    <td class="num">{{ number_format($kpi['value']) }}</td>
                    <td class="num">{{ number_format($kpi['prior']) }}</td>
                    <td class="num {{ ($kpi['change_pct'] ?? 0) >= 0 ? 'delta-up' : 'delta-down' }}">
                        @if ($kpi['change_pct'] === null)
                            n/a
                        @else
                            {{ $kpi['change_pct'] >= 0 ? '+' : '' }}{{ $kpi['change_pct'] }}%
                        @endif
                    </td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <h2>Business Health Charts</h2>
    <table class="chart-grid">
        <tr>
            @if (!empty($charts['daily_trend']))
                <td class="chart-box">
                    <div class="chart-title">Daily Activity Trend</div>
                    <img src="data:image/png;base64,{{ $charts['daily_trend'] }}" alt="Daily activity trend">
                </td>
            @endif
            @if (!empty($charts['workflow_mix']))
                <td class="chart-box">
                    <div class="chart-title">Workflow Mix</div>
                    <img src="data:image/png;base64,{{ $charts['workflow_mix'] }}" alt="Workflow mix">
                </td>
            @endif
        </tr>
        <tr>
            @if (!empty($charts['marketplace_pipeline']))
                <td class="chart-box">
                    <div class="chart-title">Marketplace Pipeline</div>
                    <img src="data:image/png;base64,{{ $charts['marketplace_pipeline'] }}" alt="Marketplace pipeline">
                </td>
            @endif
            @if (!empty($charts['top_companies']))
                <td class="chart-box">
                    <div class="chart-title">Top Companies</div>
                    <img src="data:image/png;base64,{{ $charts['top_companies'] }}" alt="Top companies">
                </td>
            @endif
        </tr>
    </table>

    <h2>Pipeline Snapshot</h2>
    <h3>Current Marketplace Queue</h3>
    <table class="pipeline-table">
        <thead>
            <tr><th>Stage</th><th class="num">Rows</th></tr>
        </thead>
        <tbody>
            @foreach ($report['pipeline']['marketplace_current'] as $row)
                <tr>
                    <td>{{ $row['stage'] }}</td>
                    <td class="num">{{ number_format($row['rows']) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <h3>Operational Rollup</h3>
    <table>
        <tbody>
            @foreach ($report['attention'] as $key => $value)
                <tr>
                    <td>{{ str($key)->replace('_', ' ')->title() }}</td>
                    <td class="num">{{ number_format((int) $value) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

  @if (!empty($report['conversions']['pushed_to_processed_pct']) || !empty($report['conversions']['processed_to_listed_pct']))
    <h3>Marketplace Conversion (Period)</h3>
    <table>
        <tbody>
            @if ($report['conversions']['pushed_to_processed_pct'] !== null)
                <tr>
                    <td>Pushed to processed</td>
                    <td class="num">{{ $report['conversions']['pushed_to_processed_pct'] }}%</td>
                </tr>
            @endif
            @if ($report['conversions']['processed_to_listed_pct'] !== null)
                <tr>
                    <td>Processed to listed</td>
                    <td class="num">{{ $report['conversions']['processed_to_listed_pct'] }}%</td>
                </tr>
            @endif
        </tbody>
    </table>
  @endif

    <div class="page-break"></div>
    <h2>ERP Workflow Operations Detail</h2>

    <h3 class="workflow-phase">1. Inbound Asset Processing</h3>
    <h4>Period workflow events</h4>
    @include('reports.partials.executive-table', ['headers' => ['Workflow', 'Status', 'Events', 'Orders', 'Latest'], 'rows' => collect($report['workflow_detail']['inbound']['period_events'] ?? [])->map(fn ($r) => [$r['workflow'], $r['status'], number_format($r['events']), number_format($r['orders']), $r['latest']])->all()])

    <h4>Current pending queue</h4>
    @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Status', 'Updated'], 'rows' => collect($report['workflow_detail']['inbound']['pending_queue'] ?? [])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])
    <p class="muted">Detailed sorting-in-progress and pickup activity moved to the appendix.</p>

    <div class="page-break"></div>
    <h3 class="workflow-phase">2. ITAD Processing Center</h3>
    <h4>Period ITAD events</h4>
    @include('reports.partials.executive-table', ['headers' => ['Workflow', 'Status', 'Events', 'Orders', 'Latest'], 'rows' => collect($report['workflow_detail']['itad']['period_events'] ?? [])->map(fn ($r) => [$r['workflow'], $r['status'], number_format($r['events']), number_format($r['orders']), $r['latest']])->all()])

    @foreach ($report['workflow_detail']['itad']['service_queues'] ?? [] as $serviceQueue)
        <h4>{{ $serviceQueue['label'] }} (pending {{ $serviceQueue['counts']['pending'] ?? 0 }}, in progress {{ $serviceQueue['counts']['in_progress'] ?? 0 }}, completed {{ $serviceQueue['counts']['completed'] ?? 0 }})</h4>
        @if (!empty($serviceQueue['rows']['pending']))
            <p class="muted">Pending items needing attention</p>
            @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Status', 'Updated'], 'rows' => collect($serviceQueue['rows']['pending'])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])
        @endif
    @endforeach
    <p class="muted">In-progress and completed ITAD queue detail moved to the appendix.</p>

    <div class="page-break"></div>
    <h3 class="workflow-phase">3. Marketplace Workflow</h3>
    <h4>Current pipeline</h4>
    @include('reports.partials.executive-table', ['headers' => ['Stage', 'Rows'], 'rows' => collect($report['workflow_detail']['marketplace']['current_pipeline'] ?? [])->map(fn ($r) => [$r['stage'], number_format($r['rows'])])->all()])

    <h4>Period marketplace activity</h4>
    @include('reports.partials.executive-table', ['headers' => ['Stage', 'Rows'], 'rows' => collect($report['workflow_detail']['marketplace']['period_activity'] ?? [])->map(fn ($r) => [$r['stage'], number_format($r['total'])])->all()])

    <h4>Pending / blocked orders</h4>
    @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Status', 'Updated'], 'rows' => collect($report['workflow_detail']['marketplace']['order_queues']['pending_blocked'] ?? [])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])
    <p class="muted">Ready-to-push, already-pushed, and recent marketplace row detail moved to the appendix.</p>

    <div class="page-break"></div>
    <h3 class="workflow-phase">4. Devices and Inspection</h3>
    @if (!empty($report['workflow_detail']['devices']['insights']))
        <div class="note">
            <strong>Executive device summary</strong>
            <ul>
                @foreach ($report['workflow_detail']['devices']['insights'] as $insight)
                    <li>{{ $insight }}</li>
                @endforeach
            </ul>
        </div>
    @endif
    <h4>Device categories</h4>
    @include('reports.partials.executive-table', ['headers' => ['Category', 'Rows'], 'rows' => collect($report['workflow_detail']['devices']['categories'] ?? [])->map(fn ($r) => [$r['label'], number_format($r['rows'])])->all()])
    <h4>Uninspected laptops by company</h4>
    @include('reports.partials.executive-table', ['headers' => ['Company', 'Units'], 'rows' => collect($report['workflow_detail']['devices']['uninspected_by_company'] ?? [])->map(fn ($r) => [$r['company'], number_format($r['units'])])->all()])

    <div class="page-break"></div>
    <h3 class="workflow-phase">5. Activity and Audit Log</h3>
    <h4>All workflow activity in period</h4>
    @include('reports.partials.executive-table', ['headers' => ['Workflow', 'Status', 'Events'], 'rows' => collect($report['workflow_detail']['activity']['all_workflow'] ?? [])->map(fn ($r) => [$r['workflow'], $r['status'], number_format($r['total'])])->all()])
    <p class="muted">Recent workflow events and worker activity detail moved to the appendix.</p>

    <div class="page-break"></div>
    <h2>Appendix</h2>

    <h3>Top Companies By New Orders</h3>
    @include('reports.partials.executive-table', ['headers' => ['Company', 'Orders'], 'rows' => collect($report['appendix']['top_companies'])->map(fn ($r) => [$r['company'], number_format($r['orders'])])->all()])

    <h3>Recent New Orders</h3>
    @include('reports.partials.executive-table', ['headers' => ['Created', 'Order', 'Company', 'Pickup'], 'rows' => collect($report['appendix']['recent_orders'])->map(fn ($r) => [$r['created'], $r['order'], $r['company'], $r['pickup']])->all()])

    <h3>Inbound Operational Detail</h3>
    <h4>Sorting in progress</h4>
    @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Status', 'Updated'], 'rows' => collect($report['workflow_detail']['inbound']['in_progress_queue'] ?? [])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])
    <h4>This week pickups</h4>
    @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Pickup', 'Updated'], 'rows' => collect($report['workflow_detail']['inbound']['week_pickups'] ?? [])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])

    <h3>ITAD Queue Detail</h3>
    @foreach ($report['workflow_detail']['itad']['service_queues'] ?? [] as $serviceQueue)
        <h4>{{ $serviceQueue['label'] }}</h4>
        @foreach (['in_progress' => 'In progress', 'completed' => 'Completed'] as $stageKey => $stageLabel)
            @if (!empty($serviceQueue['rows'][$stageKey]))
                <p class="muted">{{ $stageLabel }}</p>
                @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Status', 'Updated'], 'rows' => collect($serviceQueue['rows'][$stageKey])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])
            @endif
        @endforeach
    @endforeach

    <h3>Marketplace Operational Detail</h3>
    @foreach (['ready_to_push' => 'Ready to push', 'already_pushed' => 'Already pushed'] as $queueKey => $queueLabel)
        <h4>{{ $queueLabel }}</h4>
        @include('reports.partials.executive-table', ['headers' => ['Order', 'Company', 'Stage', 'Status', 'Updated'], 'rows' => collect($report['workflow_detail']['marketplace']['order_queues'][$queueKey] ?? [])->map(fn ($r) => [$r['source_order_id'], $r['company_name'], $r['stage'], $r['status'], $r['updated_at']])->all()])
    @endforeach
    <h4>Recent marketplace rows in period</h4>
    @include('reports.partials.executive-table', ['headers' => ['Date', 'Order', 'Company', 'Device', 'PK Status', 'Listing', 'Worker'], 'rows' => collect($report['workflow_detail']['marketplace']['recent_rows'] ?? [])->map(fn ($r) => [$r['date'], $r['order'], $r['company'], $r['device'], $r['pk_status'], $r['listing_status'], $r['worker']])->all()])

    <h3>Workflow Activity Detail</h3>
    <h4>Recent workflow events</h4>
    @include('reports.partials.executive-table', ['headers' => ['Date', 'Order', 'Company', 'Workflow', 'Status', 'Worker'], 'rows' => collect($report['workflow_detail']['activity']['recent_events'] ?? [])->map(fn ($r) => [$r['date'], $r['order'], $r['company'], $r['workflow'], $r['status'], $r['worker']])->all()])
    <h4>Worker activity</h4>
    @include('reports.partials.executive-table', ['headers' => ['Worker', 'Events', 'Latest'], 'rows' => collect($report['workflow_detail']['activity']['worker_activity'] ?? [])->map(fn ($r) => [$r['worker'], number_format($r['workflow_events']), $r['latest_activity']])->all()])
</body>
</html>
