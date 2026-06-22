import { describe, expect, it } from 'vitest';
import {
  DOCK_STALLED_BUSINESS_HOURS,
  isObservedUsFederalHoliday,
  usBusinessHoursBetween,
} from './dockStaffAlerts';

describe('dock staff business-time alerts', () => {
  it('does not consume the stalled grace period over a weekend', () => {
    const hours = usBusinessHoursBetween(
      '2026-06-12T16:00:00-04:00',
      '2026-06-15T16:00:00-04:00',
    );

    expect(hours).toBe(24);
    expect(hours).toBe(DOCK_STALLED_BUSINESS_HOURS);
  });

  it('excludes observed US federal holidays', () => {
    expect(isObservedUsFederalHoliday('2026-07-03T12:00:00-04:00')).toBe(true);

    const hours = usBusinessHoursBetween(
      '2026-07-02T12:00:00-04:00',
      '2026-07-06T12:00:00-04:00',
    );
    expect(hours).toBe(24);
  });
});
