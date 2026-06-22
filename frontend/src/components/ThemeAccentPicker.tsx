import { ACCENT_OPTIONS, normalizeAccentId } from '@/src/theme';

type ThemeAccentPickerProps = {
  accentId: string;
  onAccentChange: (accentId: string) => void;
  disabled?: boolean;
};

export default function ThemeAccentPicker({
  accentId,
  onAccentChange,
  disabled = false,
}: ThemeAccentPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {ACCENT_OPTIONS.map((opt) => {
        const selected = normalizeAccentId(accentId) === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={disabled}
            onClick={() => onAccentChange(opt.id)}
            title={`${opt.label} — ${opt.hint}`}
            className={`group relative flex items-center justify-center rounded-full transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
              selected ? 'scale-[1.08]' : 'opacity-75 hover:scale-105 hover:opacity-100'
            }`}
          >
            <span
              className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-black/10 sm:h-10 sm:w-10"
              style={{
                background: `conic-gradient(from 210deg, ${opt.swatch[0]} 0deg, ${opt.swatch[1]} 120deg, ${opt.swatch[2]} 240deg, ${opt.swatch[0]} 360deg)`,
                boxShadow: selected
                  ? `0 4px 14px ${opt.swatch[1]}66, inset 0 1px 0 rgba(255,255,255,0.3)`
                  : 'inset 0 1px 0 rgba(255,255,255,0.2), 0 1px 3px rgba(0,0,0,0.12)',
              }}
            >
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  background: 'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, transparent 50%)',
                }}
              />
            </span>
            {selected ? (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/90 shadow-sm">
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path
                      d="M2 5.5L4 7.5L8 3"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: opt.swatch[1] }}
                    />
                  </svg>
                </span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
