import type { ReactNode } from 'react';

/** Who / when line for card activity logs (emphasis spans match ErpCardActivityLog CSS). */
export function cardActivityWhoWhenDetail(
  who: string | null | undefined,
  when: string | null | undefined,
  options?: {
    verb?: 'locked' | 'updated' | 'changed' | 'completed';
    subject?: string;
  },
): ReactNode | null {
  if (!when) return null;
  const actor = who?.trim() || null;
  const verb = options?.verb ?? 'locked';
  const subject = options?.subject;

  if (verb === 'completed' && subject) {
    return actor ? (
      <>
        {subject} completed by <span className="erp-card-activity-log__emphasis">{actor}</span> on{' '}
        <span className="erp-card-activity-log__emphasis">{when}</span>
      </>
    ) : (
      <>
        {subject} completed on <span className="erp-card-activity-log__emphasis">{when}</span>
      </>
    );
  }

  if (verb === 'changed') {
    return actor ? (
      <>
        Last changed by <span className="erp-card-activity-log__emphasis">{actor}</span> on{' '}
        <span className="erp-card-activity-log__emphasis">{when}</span>
      </>
    ) : (
      <>
        Last changed on <span className="erp-card-activity-log__emphasis">{when}</span>
      </>
    );
  }

  if (verb === 'updated') {
    return actor ? (
      <>
        Last updated by <span className="erp-card-activity-log__emphasis">{actor}</span> on{' '}
        <span className="erp-card-activity-log__emphasis">{when}</span>
      </>
    ) : (
      <>
        Last updated on <span className="erp-card-activity-log__emphasis">{when}</span>
      </>
    );
  }

  return actor ? (
    <>
      Locked by <span className="erp-card-activity-log__emphasis">{actor}</span> on{' '}
      <span className="erp-card-activity-log__emphasis">{when}</span>
    </>
  ) : (
    <>
      Locked on <span className="erp-card-activity-log__emphasis">{when}</span>
    </>
  );
}
