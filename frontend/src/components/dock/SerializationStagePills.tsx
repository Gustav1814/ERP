import {
  DOCK_SERIALIZATION_QUEUE_NAV_ITEMS,
  serializationAppStageForQueueNavId,
  type SerializationAppStage,
} from '@/src/lib/queueNav';

type Props = {
  activeStage: SerializationAppStage;
  onSelect: (stage: SerializationAppStage) => void;
};

export function SerializationStagePills({ activeStage, onSelect }: Props) {
  const items = DOCK_SERIALIZATION_QUEUE_NAV_ITEMS.filter((item) => !item.hidden);

  return (
    <div className="flex flex-wrap justify-center">
      <div
        className="inline-flex max-w-full flex-wrap gap-1 rounded-full bg-subtle p-1"
        role="tablist"
        aria-label="Serialization stages"
      >
        {items.map((item) => {
          const itemStage = serializationAppStageForQueueNavId(item.id);
          if (!itemStage) return null;
          const active = itemStage === activeStage;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(itemStage)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors sm:px-4 sm:py-1.5 sm:text-sm ${
                active ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-fg'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
