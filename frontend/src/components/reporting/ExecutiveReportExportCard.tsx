import { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Download, FileSpreadsheet, FileText, RotateCcw, Sparkles } from 'lucide-react';
import { Card, ThemedSelect } from '@/src/components/ui';
import { downloadExecutiveReport } from '@/src/lib/prebuiltReporting';
import {
  executiveDateRangesMatch,
  executiveDefaultDateRange,
  formatExecutiveReportRangeLabel,
  validateExecutiveReportDateRange,
  type ExecutiveReportDateRange,
  type ExecutiveReportPeriod,
} from '@/src/lib/executiveReportExport';
import { cn } from '@/src/lib/utils';

export function ExecutiveReportExportCard() {
  const [period, setPeriod] = useState<ExecutiveReportPeriod>('monthly');
  const [dateRange, setDateRange] = useState<ExecutiveReportDateRange>(() => executiveDefaultDateRange('monthly'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const periodDefaults = useMemo(() => executiveDefaultDateRange(period), [period]);
  const rangeLabel = useMemo(() => formatExecutiveReportRangeLabel(dateRange), [dateRange]);
  const datesCustomized = !executiveDateRangesMatch(dateRange, periodDefaults);
  const validationError = validateExecutiveReportDateRange(dateRange);
  const activePresetLabel = period === 'weekly' ? 'This week' : 'This month';

  useEffect(() => {
    setDateRange(executiveDefaultDateRange(period));
  }, [period]);

  const generateReport = async (format: 'pdf' | 'docx') => {
    const rangeError = validateExecutiveReportDateRange(dateRange);
    if (rangeError) {
      setError(rangeError);
      return;
    }

    setLoading(true);
    setError('');
    try {
      await downloadExecutiveReport({
        period,
        from: dateRange.from,
        to: dateRange.to,
        format,
      });
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Executive report could not be generated.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="erp-executive-export-card border p-0">
      <div className="relative z-[1] space-y-5 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="erp-executive-export-icon shrink-0" aria-hidden>
              <FileText size={20} />
            </div>
            <div className="min-w-0 space-y-2">
              <p className="erp-executive-export-kicker">
                <Sparkles size={12} aria-hidden />
                CEO report
              </p>
              <div>
                <p className="text-[1.05rem] font-semibold tracking-[-0.02em] text-fg">Executive report export</p>
                <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted">
                  A polished PDF or DOCX with charts, period comparisons, full workflow depth, and operational risks — ready for leadership review.
                </p>
              </div>
              <div className="erp-executive-export-meta">
                <span className="erp-executive-export-pill">Leadership-ready narrative</span>
                <span className="erp-executive-export-pill">Period comparisons included</span>
                <span className="erp-executive-export-pill">Workflow risk highlights</span>
              </div>
            </div>
          </div>

          <div className="erp-executive-export-actions flex w-full shrink-0 flex-wrap gap-2 sm:w-auto sm:justify-end">
            <button
              type="button"
              className="btn-primary inline-flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-xs sm:flex-none"
              onClick={() => void generateReport('pdf')}
              disabled={loading || Boolean(validationError)}
            >
              <Download size={14} aria-hidden />
              {loading ? 'Generating…' : 'Download PDF'}
            </button>
            <button
              type="button"
              className="btn-secondary inline-flex flex-1 items-center justify-center gap-2 px-4 py-2.5 text-xs sm:flex-none"
              onClick={() => void generateReport('docx')}
              disabled={loading || Boolean(validationError)}
            >
              <FileSpreadsheet size={14} aria-hidden />
              Download DOCX
            </button>
          </div>
        </div>

        <div className="erp-executive-export-window-panel">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
              <div className="erp-executive-export-window-summary">
                <div className="flex items-center gap-2.5">
                  <span className="erp-executive-export-window-icon" aria-hidden>
                    <CalendarRange size={15} />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-fg">Reporting window</p>
                    <p className="text-[11px] text-muted">{rangeLabel}</p>
                  </div>
                </div>
              </div>

              <div className="erp-executive-export-insights">
                <div className="erp-executive-export-insight">
                  <span className="erp-executive-export-insight-label">Preset</span>
                  <span className="erp-executive-export-insight-value">{activePresetLabel}</span>
                </div>
                <div className="erp-executive-export-insight">
                  <span className="erp-executive-export-insight-label">Window</span>
                  <span className="erp-executive-export-insight-value">{datesCustomized ? 'Custom dates' : 'Default range'}</span>
                </div>
                <div className="erp-executive-export-insight">
                  <span className="erp-executive-export-insight-label">Format</span>
                  <span className="erp-executive-export-insight-value">PDF or DOCX</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-[11px]"
              onClick={() => setDateRange(periodDefaults)}
              disabled={!datesCustomized || loading}
            >
              <RotateCcw size={12} aria-hidden />
              Reset dates
            </button>
          </div>

          <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(12rem,13rem)_minmax(0,1fr)_minmax(0,1fr)]">
            <label className="erp-executive-export-control block">
              <span className="label-mono">Period preset</span>
              <ThemedSelect
                wrapperClassName="mt-2 w-full"
                className="h-11 text-sm"
                value={period}
                onChange={(event) => setPeriod(event.target.value as ExecutiveReportPeriod)}
              >
                <option value="weekly">This week</option>
                <option value="monthly">This month</option>
              </ThemedSelect>
            </label>

            <label className="erp-executive-export-control block">
              <span className="label-mono">From</span>
              <input
                type="date"
                className={cn('erp-executive-export-date input-surface mt-2 h-11 w-full px-4 text-[12px]', validationError && 'border-rose')}
                value={dateRange.from}
                max={dateRange.to || undefined}
                onChange={(event) => setDateRange((current) => ({ ...current, from: event.target.value }))}
              />
            </label>

            <label className="erp-executive-export-control block">
              <span className="label-mono">To</span>
              <input
                type="date"
                className={cn('erp-executive-export-date input-surface mt-2 h-11 w-full px-4 text-[12px]', validationError && 'border-rose')}
                value={dateRange.to}
                min={dateRange.from || undefined}
                onChange={(event) => setDateRange((current) => ({ ...current, to: event.target.value }))}
              />
            </label>
          </div>

          {validationError ? <p className="mt-3 text-[11px] text-rose">{validationError}</p> : null}
          {error ? <p className="mt-3 text-[11px] text-rose">{error}</p> : null}
        </div>
      </div>
    </Card>
  );
}
