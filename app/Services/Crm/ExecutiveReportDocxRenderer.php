<?php

namespace App\Services\Crm;

use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Shared\Converter;
use PhpOffice\PhpWord\SimpleType\Jc;

class ExecutiveReportDocxRenderer
{
    /**
     * @param  array<string, mixed>  $report
     * @param  array<string, string>  $charts base64 PNG
     */
    public function render(array $report, array $charts): string
    {
        $phpWord = new PhpWord;
        $phpWord->setDefaultFontName('Arial');
        $phpWord->setDefaultFontSize(10);

        $section = $phpWord->addSection([
            'marginTop' => Converter::inchToTwip(0.75),
            'marginBottom' => Converter::inchToTwip(0.75),
            'marginLeft' => Converter::inchToTwip(0.85),
            'marginRight' => Converter::inchToTwip(0.85),
        ]);

        $section->addTitle((string) ($report['title'] ?? 'ERP Executive Report'), 0);
        $section->addText(
            'Period: '.$report['start']->toFormattedDateString().' to '.$report['end']->toFormattedDateString(),
            ['color' => '64748B'],
        );
        $section->addText(
            'Generated: '.$report['generated_at']->toDayDateTimeString(),
            ['color' => '64748B'],
        );
        $section->addTextBreak(1);

        $section->addTitle('Executive Summary', 1);
        foreach ($report['insights'] ?? [] as $insight) {
            $section->addListItem((string) $insight, 0, null, 'multilevel');
        }
        $section->addTextBreak(1);

        $this->addKpiTable($section, $report['kpis'] ?? []);
        $section->addTextBreak(1);

        $section->addTitle('Business Health Charts', 1);
        $this->addCharts($section, $charts);

        $section->addTitle('Pipeline Snapshot', 1);
        $this->addTable($section, ['Stage', 'Current rows'], array_map(
            fn ($row) => [(string) ($row['stage'] ?? ''), (string) ($row['rows'] ?? 0)],
            $report['pipeline']['marketplace_current'] ?? [],
        ));

        $section->addTextBreak(1);
        $section->addTitle('Risks and Attention', 1);
        foreach ($report['attention'] ?? [] as $key => $value) {
            $section->addText($this->label((string) $key).': '.number_format((int) $value));
        }

        $workflow = $report['workflow_detail'] ?? [];
        $section->addPageBreak();
        $section->addTitle('ERP Workflow Operations Detail', 1);

        $this->addWorkflowInbound($section, $workflow['inbound'] ?? []);
        $section->addPageBreak();
        $this->addWorkflowItad($section, $workflow['itad'] ?? []);
        $section->addPageBreak();
        $this->addWorkflowMarketplace($section, $workflow['marketplace'] ?? []);
        $section->addPageBreak();
        $this->addWorkflowDevices($section, $workflow['devices'] ?? []);
        $section->addPageBreak();
        $this->addWorkflowActivity($section, $workflow['activity'] ?? []);

        $section->addPageBreak();
        $section->addTitle('Appendix', 1);
        $section->addTitle('Top Companies', 2);
        $this->addTable($section, ['Company', 'Orders'], array_map(
            fn ($row) => [(string) ($row['company'] ?? ''), (string) ($row['orders'] ?? 0)],
            $report['appendix']['top_companies'] ?? [],
        ));

        $section->addTitle('Recent Orders', 2);
        $this->addTable($section, ['Created', 'Order', 'Company', 'Pickup'], array_map(
            fn ($row) => [(string) ($row['created'] ?? ''), (string) ($row['order'] ?? ''), (string) ($row['company'] ?? ''), (string) ($row['pickup'] ?? '')],
            $report['appendix']['recent_orders'] ?? [],
        ));

        $this->addOperationalAppendix($section, $workflow);

        $temp = tempnam(sys_get_temp_dir(), 'erp-exec-docx-');
        if ($temp === false) {
            throw new \RuntimeException('Could not create temporary DOCX file.');
        }

        $path = $temp.'.docx';
        @unlink($temp);
        $writer = \PhpOffice\PhpWord\IOFactory::createWriter($phpWord, 'Word2007');
        $writer->save($path);

        $binary = file_get_contents($path);
        @unlink($path);

        if ($binary === false) {
            throw new \RuntimeException('Could not read generated DOCX file.');
        }

        return $binary;
    }

    /**
     * @param  array<int, array<string, mixed>>  $kpis
     */
    private function addKpiTable($section, array $kpis): void
    {
        $rows = array_map(function (array $kpi) {
            $change = $kpi['change_pct'];
            $delta = $change === null ? 'n/a' : (($change >= 0 ? '+' : '').$change.'%');

            return [
                (string) ($kpi['label'] ?? ''),
                number_format((int) ($kpi['value'] ?? 0)),
                number_format((int) ($kpi['prior'] ?? 0)),
                $delta,
            ];
        }, $kpis);

        $this->addTable($section, ['Metric', 'Current', 'Prior', 'Change'], $rows);
    }

    /**
     * @param  array<string, string>  $charts
     */
    private function addCharts($section, array $charts): void
    {
        $titles = [
            'daily_trend' => 'Daily Activity Trend',
            'workflow_mix' => 'Workflow Mix',
            'marketplace_pipeline' => 'Marketplace Pipeline',
            'top_companies' => 'Top Companies',
        ];

        foreach ($titles as $key => $title) {
            if (empty($charts[$key])) {
                continue;
            }

            $section->addTitle($title, 2);
            $imagePath = $this->writeTempImage($charts[$key]);
            if ($imagePath) {
                $section->addImage($imagePath, ['width' => 480, 'height' => 240, 'alignment' => Jc::CENTER]);
                @unlink($imagePath);
            }
            $section->addTextBreak(1);
        }
    }

    private function writeTempImage(string $base64): ?string
    {
        $binary = base64_decode($base64, true);
        if ($binary === false) {
            return null;
        }

        $path = tempnam(sys_get_temp_dir(), 'erp-chart-');
        if ($path === false) {
            return null;
        }

        $imagePath = $path.'.png';
        @unlink($path);
        file_put_contents($imagePath, $binary);

        return $imagePath;
    }

    /**
     * @param  list<string>  $headers
     * @param  list<list<string>>  $rows
     */
    private function addTable($section, array $headers, array $rows): void
    {
        if ($rows === []) {
            $section->addText('No data for this section.', ['italic' => true, 'color' => '64748B']);

            return;
        }

        $table = $section->addTable(['borderSize' => 6, 'borderColor' => 'D9E2EC', 'cellMargin' => 80]);
        $table->addRow();
        foreach ($headers as $header) {
            $table->addCell(2200, ['bgColor' => 'EDF5F2'])->addText($header, ['bold' => true]);
        }

        foreach ($rows as $row) {
            $table->addRow();
            foreach ($row as $cell) {
                $table->addCell(2200)->addText($cell);
            }
        }
    }

    private function label(string $value): string
    {
        return str($value)->replace('_', ' ')->title()->toString();
    }

    /**
     * @param  array<string, mixed>  $inbound
     */
    private function addWorkflowInbound($section, array $inbound): void
    {
        $section->addTitle('1. Inbound Asset Processing', 2);

        $section->addTitle('Period workflow events', 3);
        $this->addTable($section, ['Workflow', 'Status', 'Events', 'Orders', 'Latest'], array_map(
            fn ($row) => [
                (string) ($row['workflow'] ?? ''),
                (string) ($row['status'] ?? ''),
                number_format((int) ($row['events'] ?? 0)),
                number_format((int) ($row['orders'] ?? 0)),
                (string) ($row['latest'] ?? ''),
            ],
            $inbound['period_events'] ?? [],
        ));

        $this->addOrderQueueTable($section, 'Current pending queue', $inbound['pending_queue'] ?? []);
        $section->addText('Detailed sorting-in-progress and pickup activity moved to the appendix.', ['italic' => true, 'color' => '64748B']);
    }

    /**
     * @param  array<string, mixed>  $itad
     */
    private function addWorkflowItad($section, array $itad): void
    {
        $section->addTitle('2. ITAD Processing Center', 2);

        $section->addTitle('Period ITAD events', 3);
        $this->addTable($section, ['Workflow', 'Status', 'Events', 'Orders', 'Latest'], array_map(
            fn ($row) => [
                (string) ($row['workflow'] ?? ''),
                (string) ($row['status'] ?? ''),
                number_format((int) ($row['events'] ?? 0)),
                number_format((int) ($row['orders'] ?? 0)),
                (string) ($row['latest'] ?? ''),
            ],
            $itad['period_events'] ?? [],
        ));

        foreach ($itad['service_queues'] ?? [] as $serviceQueue) {
            $counts = $serviceQueue['counts'] ?? [];
            $section->addTitle(sprintf(
                '%s (pending %d, in progress %d, completed %d)',
                (string) ($serviceQueue['label'] ?? ''),
                (int) ($counts['pending'] ?? 0),
                (int) ($counts['in_progress'] ?? 0),
                (int) ($counts['completed'] ?? 0),
            ), 3);

            $rows = $serviceQueue['rows']['pending'] ?? [];
            if ($rows !== []) {
                $section->addText('Pending items needing attention', ['italic' => true, 'color' => '64748B']);
                $this->addOrderQueueTable($section, null, $rows);
            }
        }
        $section->addText('In-progress and completed ITAD queue detail moved to the appendix.', ['italic' => true, 'color' => '64748B']);
    }

    /**
     * @param  array<string, mixed>  $marketplace
     */
    private function addWorkflowMarketplace($section, array $marketplace): void
    {
        $section->addTitle('3. Marketplace Workflow', 2);

        $section->addTitle('Current pipeline', 3);
        $this->addTable($section, ['Stage', 'Rows'], array_map(
            fn ($row) => [(string) ($row['stage'] ?? ''), number_format((int) ($row['rows'] ?? 0))],
            $marketplace['current_pipeline'] ?? [],
        ));

        $section->addTitle('Period marketplace activity', 3);
        $this->addTable($section, ['Stage', 'Rows'], array_map(
            fn ($row) => [(string) ($row['stage'] ?? ''), number_format((int) ($row['total'] ?? 0))],
            $marketplace['period_activity'] ?? [],
        ));

        $this->addOrderQueueTable($section, 'Pending / blocked', $marketplace['order_queues']['pending_blocked'] ?? []);
        $section->addText('Ready-to-push, already-pushed, and recent marketplace row detail moved to the appendix.', ['italic' => true, 'color' => '64748B']);
    }

    /**
     * @param  array<string, mixed>  $devices
     */
    private function addWorkflowDevices($section, array $devices): void
    {
        $section->addTitle('4. Devices and Inspection', 2);

        foreach ($devices['insights'] ?? [] as $insight) {
            $section->addListItem((string) $insight, 0, null, 'multilevel');
        }
        if (! empty($devices['insights'] ?? [])) {
            $section->addTextBreak(1);
        }

        $section->addTitle('Device categories', 3);
        $this->addTable($section, ['Category', 'Rows'], array_map(
            fn ($row) => [(string) ($row['label'] ?? ''), number_format((int) ($row['rows'] ?? 0))],
            $devices['categories'] ?? [],
        ));

        $section->addTitle('Uninspected laptops by company', 3);
        $this->addTable($section, ['Company', 'Units'], array_map(
            fn ($row) => [(string) ($row['company'] ?? ''), number_format((int) ($row['units'] ?? 0))],
            $devices['uninspected_by_company'] ?? [],
        ));
    }

    /**
     * @param  array<string, mixed>  $activity
     */
    private function addWorkflowActivity($section, array $activity): void
    {
        $section->addTitle('5. Activity and Audit Log', 2);

        $section->addTitle('All workflow activity in period', 3);
        $this->addTable($section, ['Workflow', 'Status', 'Events'], array_map(
            fn ($row) => [
                (string) ($row['workflow'] ?? ''),
                (string) ($row['status'] ?? ''),
                number_format((int) ($row['total'] ?? 0)),
            ],
            $activity['all_workflow'] ?? [],
        ));
        $section->addText('Recent workflow events and worker activity detail moved to the appendix.', ['italic' => true, 'color' => '64748B']);
    }

    /**
     * @param  list<array<string, string>>  $rows
     */
    private function addOrderQueueTable($section, ?string $title, array $rows): void
    {
        if ($title !== null) {
            $section->addTitle($title, 3);
        }

        $this->addTable($section, ['Order', 'Company', 'Stage', 'Status', 'Updated'], array_map(
            fn ($row) => [
                (string) ($row['source_order_id'] ?? ''),
                (string) ($row['company_name'] ?? ''),
                (string) ($row['stage'] ?? ''),
                (string) ($row['status'] ?? ''),
                (string) ($row['updated_at'] ?? ''),
            ],
            $rows,
        ));
    }

    /**
     * @param  array<string, mixed>  $workflow
     */
    private function addOperationalAppendix($section, array $workflow): void
    {
        $inbound = $workflow['inbound'] ?? [];
        $itad = $workflow['itad'] ?? [];
        $marketplace = $workflow['marketplace'] ?? [];
        $activity = $workflow['activity'] ?? [];

        $section->addTitle('Inbound Operational Detail', 2);
        $this->addOrderQueueTable($section, 'Sorting in progress', $inbound['in_progress_queue'] ?? []);
        $this->addOrderQueueTable($section, 'This week pickups', $inbound['week_pickups'] ?? []);

        $section->addTitle('ITAD Queue Detail', 2);
        foreach ($itad['service_queues'] ?? [] as $serviceQueue) {
            $section->addTitle((string) ($serviceQueue['label'] ?? 'Service queue'), 3);
            foreach (['in_progress' => 'In progress', 'completed' => 'Completed'] as $stageKey => $stageLabel) {
                $rows = $serviceQueue['rows'][$stageKey] ?? [];
                if ($rows === []) {
                    continue;
                }
                $this->addOrderQueueTable($section, $stageLabel, $rows);
            }
        }

        $section->addTitle('Marketplace Operational Detail', 2);
        foreach (['ready_to_push' => 'Ready to push', 'already_pushed' => 'Already pushed'] as $queueKey => $queueLabel) {
            $this->addOrderQueueTable($section, $queueLabel, $marketplace['order_queues'][$queueKey] ?? []);
        }
        $section->addTitle('Recent marketplace rows in period', 3);
        $this->addTable($section, ['Date', 'Order', 'Company', 'Device', 'PK Status', 'Listing', 'Worker'], array_map(
            fn ($row) => [
                (string) ($row['date'] ?? ''),
                (string) ($row['order'] ?? ''),
                (string) ($row['company'] ?? ''),
                (string) ($row['device'] ?? ''),
                (string) ($row['pk_status'] ?? ''),
                (string) ($row['listing_status'] ?? ''),
                (string) ($row['worker'] ?? ''),
            ],
            $marketplace['recent_rows'] ?? [],
        ));

        $section->addTitle('Workflow Activity Detail', 2);
        $section->addTitle('Recent workflow events', 3);
        $this->addTable($section, ['Date', 'Order', 'Company', 'Workflow', 'Status', 'Worker'], array_map(
            fn ($row) => [
                (string) ($row['date'] ?? ''),
                (string) ($row['order'] ?? ''),
                (string) ($row['company'] ?? ''),
                (string) ($row['workflow'] ?? ''),
                (string) ($row['status'] ?? ''),
                (string) ($row['worker'] ?? ''),
            ],
            $activity['recent_events'] ?? [],
        ));
        $section->addTitle('Worker activity', 3);
        $this->addTable($section, ['Worker', 'Events', 'Latest'], array_map(
            fn ($row) => [
                (string) ($row['worker'] ?? ''),
                number_format((int) ($row['workflow_events'] ?? 0)),
                (string) ($row['latest_activity'] ?? ''),
            ],
            $activity['worker_activity'] ?? [],
        ));
    }
}
