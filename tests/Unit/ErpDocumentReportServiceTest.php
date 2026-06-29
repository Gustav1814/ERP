<?php

namespace Tests\Unit;

use App\Models\User;
use App\Services\Crm\ErpDocumentReportService;
use App\Services\Crm\ExecutiveReportAssembler;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ErpDocumentReportServiceTest extends TestCase
{
    public function test_generate_pdf_and_docx_return_non_empty_binaries(): void
    {
        if (! User::query()->exists()) {
            $this->markTestSkipped('No users available for executive report generation.');
        }

        Http::fake([
            'quickchart.io/*' => Http::response(base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), 200, ['Content-Type' => 'image/png']),
        ]);

        $service = app(ErpDocumentReportService::class);
        $user = User::query()->first();

        $pdf = $service->generatePdf($user, 'weekly');
        $this->assertStringEndsWith('.pdf', $pdf['filename']);
        $this->assertSame('application/pdf', $pdf['content_type']);
        $this->assertNotSame('', $pdf['binary']);

        $docx = $service->generateDocx($user, 'weekly');
        $this->assertStringEndsWith('.docx', $docx['filename']);
        $this->assertSame('application/vnd.openxmlformats-officedocument.wordprocessingml.document', $docx['content_type']);
        $this->assertNotSame('', $docx['binary']);
    }

    public function test_assembler_includes_workflow_detail_sections(): void
    {
        if (! User::query()->exists()) {
            $this->markTestSkipped('No users available for executive report generation.');
        }

        $assembler = app(ExecutiveReportAssembler::class);
        $user = User::query()->first();
        $report = $assembler->assemble($user, 'weekly');

        $this->assertArrayHasKey('workflow_detail', $report);
        foreach (['inbound', 'itad', 'marketplace', 'devices', 'activity'] as $section) {
            $this->assertArrayHasKey($section, $report['workflow_detail'], "Missing workflow_detail.{$section}");
        }

        $this->assertArrayHasKey('top_companies', $report['appendix']);
        $this->assertArrayHasKey('recent_orders', $report['appendix']);
        $this->assertArrayNotHasKey('worker_activity', $report['appendix']);
        $this->assertArrayNotHasKey('uninspected_by_company', $report['appendix']);
    }
}
