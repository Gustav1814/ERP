import { cn } from '@/src/lib/utils';

export type WorkflowStageTab = {
  id: string;
  label: string;
};

type Props = {
  tabs: WorkflowStageTab[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
  className?: string;
};

/** Horizontal underline tabs for workflow stages (not pill buttons). */
export function WorkflowStageTabs({ tabs, activeId, onSelect, ariaLabel, className }: Props) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn('flex flex-wrap gap-0 border-b border-divider', className)}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(tab.id)}
            className={cn(
              '-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
              active
                ? 'border-accent text-accent'
                : 'border-transparent text-muted hover:border-divider hover:text-fg',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
