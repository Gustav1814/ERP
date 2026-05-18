import { Calendar, Clock, Loader2, type LucideIcon } from 'lucide-react';
import {
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS,
  serializationAppStageForQueueNavId,
  type SerializationAppStage,
} from '@/src/lib/queueNav';

type Props = {
  activeStage: SerializationAppStage;
  onSelect: (stage: SerializationAppStage) => void;
};

const STAGE_ICONS: Record<SerializationAppStage, LucideIcon> = {
  scheduled: Calendar,
  pending: Clock,
  in_progress: Loader2,
  completed: Calendar,
};

export function SerializationStagePills({ activeStage, onSelect }: Props) {
  const items = DOCK_SERIALIZATION_QUEUE_NAV_ITEMS.filter((item) => !item.hidden);

  return (
    <div
      className="grid w-full grid-cols-1 gap-4 md:grid-cols-3"
      role="tablist"
      aria-label="Serialization stages"
    >
      {items.map((item) => {
        const itemStage = serializationAppStageForQueueNavId(item.id);
        if (!itemStage) return null;
        const active = itemStage === activeStage;
        const Icon = STAGE_ICONS[itemStage];

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(itemStage)}
            className={`group flex min-h-[3.25rem] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border px-4 py-4 text-center transition-all duration-200 sm:min-h-[3.5rem] sm:gap-2 sm:py-5 ${
              active
                ? 'border-transparent bg-accent text-white shadow-[0_4px_18px_color-mix(in_srgb,var(--accent)_38%,transparent)]'
                : 'glass-card border-divider bg-subtle/90 text-muted hover:border-[color-mix(in_srgb,var(--accent)_28%,var(--divider))] hover:bg-subtle hover:text-fg hover:shadow-sm'
            }`}
          >
            <Icon
              size={18}
              strokeWidth={active ? 2.25 : 1.75}
              className={`shrink-0 transition-colors ${active ? 'text-white/95' : 'text-accent group-hover:text-accent'}`}
            />
            <span className="text-sm font-semibold leading-snug tracking-tight sm:text-[15px]">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
