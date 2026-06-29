<?php

namespace App\Services\Crm;

use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;

class ErpDocumentReportService
{
    public function __construct(
        private readonly ExecutiveReportAssembler $assembler,
        private readonly ExecutiveReportChartFactory $charts,
        private readonly ExecutiveReportDocxRenderer $docxRenderer,
    ) {}

    /**
     * @return array{filename: string, binary: string, content_type: string}
     */
    public function generatePdf(User $user, string $period, ?string $from = null, ?string $to = null): array
    {
        $report = $this->assembler->assemble($user, $period, $from, $to);
        $chartImages = $this->charts->build($report['chart_datasets'] ?? []);

        $pdf = Pdf::loadView('reports.executive-report', [
            'report' => $report,
            'charts' => $chartImages,
        ])->setPaper('a4', 'portrait');

        return [
            'filename' => $this->assembler->filename($report['period_label'], $report['start'], $report['end'], 'pdf'),
            'binary' => $pdf->output(),
            'content_type' => 'application/pdf',
        ];
    }

    /**
     * @return array{filename: string, binary: string, content_type: string}
     */
    public function generateDocx(User $user, string $period, ?string $from = null, ?string $to = null): array
    {
        $report = $this->assembler->assemble($user, $period, $from, $to);
        $chartImages = $this->charts->build($report['chart_datasets'] ?? []);

        return [
            'filename' => $this->assembler->filename($report['period_label'], $report['start'], $report['end'], 'docx'),
            'binary' => $this->docxRenderer->render($report, $chartImages),
            'content_type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ];
    }
}
