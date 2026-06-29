import { ModalFrame, ThemedSelect } from '@/src/components/ui';
import { MdyDatePicker } from '@/src/components/ui/MdyDatePicker';
import { normalizeWipeCalendarValue } from '@/src/lib/summaryCsvImport';
import { SUMMARY_TEST_RESULT_FIELDS } from '@/src/lib/summaryTestResultFields';

export type ReturnsSummaryDraft = Record<string, string>;

const COSMETIC_GRADE_OPTIONS = ['A+', 'A', 'A-', 'B', 'C', 'D'];

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function buildReturnsSummaryDraft(raw: Record<string, unknown>): ReturnsSummaryDraft {
  const draft: ReturnsSummaryDraft = {};
  const booleanFields = new Set(['data_wipe_enabled']);
  const fields = [
    'device_type',
    'location',
    'part_number',
    'serial_number',
    'model_type',
    'processor',
    'gpu',
    'ram',
    'storage',
    'os',
    'battery_health',
    'display',
    'touch',
    'cosmetic_condition_grade',
    'data_wipe_enabled',
    'data_wipe_calendar',
    'hdd_model',
    'hdd_serial_number',
    'secondary_hdd_model',
    'secondary_hdd_serial_number',
    ...SUMMARY_TEST_RESULT_FIELDS.map((field) => field.id),
    'returns_next_step',
    'returns_notes',
  ];
  for (const field of fields) {
    if (booleanFields.has(field)) {
      draft[field] = Boolean(raw[field]) ? 'yes' : 'no';
    } else {
      draft[field] = text(raw[field]);
    }
  }
  return draft;
}

export function returnsSummaryDraftHasChanges(
  baseline: ReturnsSummaryDraft,
  draft: ReturnsSummaryDraft,
): boolean {
  const keys = new Set([...Object.keys(baseline), ...Object.keys(draft)]);
  for (const key of keys) {
    if ((draft[key] ?? '') !== (baseline[key] ?? '')) return true;
  }
  return false;
}

type ReturnsSummaryRowModalProps = {
  draft: ReturnsSummaryDraft;
  orderIdDisplay: string;
  deviceTypeOptions: string[];
  nextStepOptions: string[];
  saving?: boolean;
  error?: string;
  onChange: (patch: Partial<ReturnsSummaryDraft>) => void;
  onClose: () => void;
  onSave: () => void;
};

export function ReturnsSummaryRowModal({
  draft,
  orderIdDisplay,
  deviceTypeOptions,
  nextStepOptions,
  saving = false,
  error = '',
  onChange,
  onClose,
  onSave,
}: ReturnsSummaryRowModalProps) {
  return (
    <ModalFrame
      panelClassName="max-w-[calc(100vw-2rem)] p-5 sm:p-6 lg:max-w-[min(56rem,calc(100vw-26rem))]"
      onBackdropClick={onClose}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label-mono">Edit return row</p>
          <h3 className="font-display mt-1 text-xl font-semibold text-fg">
            {draft.device_type || 'Inventory row'}
          </h3>
        </div>
        <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className="label-mono">Type</span>
          {deviceTypeOptions.length > 0 ? (
            <ThemedSelect
              wrapperClassName="mt-1 w-full"
              className="h-10 text-sm"
              value={draft.device_type ?? ''}
              onChange={(event) => onChange({ device_type: event.target.value })}
            >
              <option value="">—</option>
              {draft.device_type && !deviceTypeOptions.includes(draft.device_type) ? (
                <option value={draft.device_type}>{draft.device_type}</option>
              ) : null}
              {deviceTypeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </ThemedSelect>
          ) : (
            <input
              className="input-surface mt-1 w-full"
              value={draft.device_type ?? ''}
              onChange={(event) => onChange({ device_type: event.target.value })}
            />
          )}
        </label>

        <label className="block">
          <span className="label-mono">Order ID</span>
          <input className="input-surface mt-1 w-full font-mono" value={orderIdDisplay} readOnly />
        </label>

        <label className="block">
          <span className="label-mono">Location</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.location ?? ''}
            onChange={(event) => onChange({ location: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Part #</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.part_number ?? ''}
            onChange={(event) => onChange({ part_number: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Serial</span>
          <input
            className="input-surface mt-1 w-full font-mono"
            value={draft.serial_number ?? ''}
            onChange={(event) => onChange({ serial_number: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Model</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.model_type ?? ''}
            onChange={(event) => onChange({ model_type: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Processor</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.processor ?? ''}
            onChange={(event) => onChange({ processor: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">GPU</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.gpu ?? ''}
            onChange={(event) => onChange({ gpu: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">RAM</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.ram ?? ''}
            onChange={(event) => onChange({ ram: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Storage</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.storage ?? ''}
            onChange={(event) => onChange({ storage: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">OS</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.os ?? ''}
            onChange={(event) => onChange({ os: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Battery</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.battery_health ?? ''}
            onChange={(event) => onChange({ battery_health: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Display</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.display ?? ''}
            onChange={(event) => onChange({ display: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Touch</span>
          <ThemedSelect
            wrapperClassName="mt-1 w-full"
            className="h-10 text-sm"
            value={draft.touch ?? ''}
            onChange={(event) => onChange({ touch: event.target.value })}
          >
            <option value="">—</option>
            {['yes', 'no'].map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </ThemedSelect>
        </label>

        <label className="block">
          <span className="label-mono">Grade</span>
          <ThemedSelect
            wrapperClassName="mt-1 w-full"
            className="h-10 text-sm"
            value={draft.cosmetic_condition_grade ?? ''}
            onChange={(event) => onChange({ cosmetic_condition_grade: event.target.value })}
          >
            <option value="">—</option>
            {COSMETIC_GRADE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </ThemedSelect>
        </label>

        <label className="block">
          <span className="label-mono">Data Wipe</span>
          <ThemedSelect
            wrapperClassName="mt-1 w-full"
            className="h-10 text-sm"
            value={(draft.data_wipe_enabled ?? 'no').toLowerCase() === 'yes' ? 'Yes' : 'No'}
            onChange={(event) =>
              onChange({ data_wipe_enabled: event.target.value === 'Yes' ? 'yes' : 'no' })
            }
          >
            <option value="No">No</option>
            <option value="Yes">Yes</option>
          </ThemedSelect>
        </label>

        <label className="block">
          <span className="label-mono">Wipe Date</span>
          <MdyDatePicker
            className="erp-marketplace-inline-date mt-1 w-full"
            value={normalizeWipeCalendarValue(draft.data_wipe_calendar ?? '')}
            onChange={(next) => onChange({ data_wipe_calendar: next })}
            size="compact"
            aria-label="Wipe date"
          />
        </label>

        <label className="block">
          <span className="label-mono">HDD Model</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.hdd_model ?? ''}
            onChange={(event) => onChange({ hdd_model: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">HDD Serial</span>
          <input
            className="input-surface mt-1 w-full font-mono"
            value={draft.hdd_serial_number ?? ''}
            onChange={(event) => onChange({ hdd_serial_number: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Secondary HDD Model</span>
          <input
            className="input-surface mt-1 w-full"
            value={draft.secondary_hdd_model ?? ''}
            onChange={(event) => onChange({ secondary_hdd_model: event.target.value })}
          />
        </label>

        <label className="block">
          <span className="label-mono">Secondary HDD Serial</span>
          <input
            className="input-surface mt-1 w-full font-mono"
            value={draft.secondary_hdd_serial_number ?? ''}
            onChange={(event) => onChange({ secondary_hdd_serial_number: event.target.value })}
          />
        </label>

        {SUMMARY_TEST_RESULT_FIELDS.map((field) => (
          <label key={field.id} className="block">
            <span className="label-mono">{field.label}</span>
            <input
              className="input-surface mt-1 w-full"
              value={draft[field.id] ?? ''}
              onChange={(event) => onChange({ [field.id]: event.target.value })}
            />
          </label>
        ))}

        <label className="block sm:col-span-2">
          <span className="label-mono">Next Step</span>
          <ThemedSelect
            wrapperClassName="mt-1 w-full"
            className="h-10 text-sm"
            value={draft.returns_next_step ?? ''}
            onChange={(event) => onChange({ returns_next_step: event.target.value })}
            menuMinWidth={320}
          >
            <option value="">—</option>
            {draft.returns_next_step && !nextStepOptions.includes(draft.returns_next_step) ? (
              <option value={draft.returns_next_step}>{draft.returns_next_step}</option>
            ) : null}
            {nextStepOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </ThemedSelect>
        </label>

        <label className="block sm:col-span-2 lg:col-span-3">
          <span className="label-mono">Returns Notes</span>
          <textarea
            className="input-surface mt-1 min-h-24 w-full resize-y"
            value={draft.returns_notes ?? ''}
            onChange={(event) => onChange({ returns_notes: event.target.value })}
          />
        </label>
      </div>

      {error ? <p className="mt-4 text-sm text-rose">{error}</p> : null}

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary px-4 py-2 text-sm" onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={onSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save Row'}
        </button>
      </div>
    </ModalFrame>
  );
}
