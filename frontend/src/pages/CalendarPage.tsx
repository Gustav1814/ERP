import { PageHeader } from '@/src/components/ui';
import { EventManager } from '@/src/components/EventManager';

export default function CalendarPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Calendar"
        description="Schedule and manage events across month, week, day, and list views."
      />
      <EventManager defaultView="month" />
    </div>
  );
}
