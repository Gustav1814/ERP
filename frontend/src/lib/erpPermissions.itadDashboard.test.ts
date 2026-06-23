import { describe, expect, it } from 'vitest';
import {
  isDashboardHashRoute,
  isItadRole,
  shouldShowItadDashboardForRoles,
} from './erpPermissions';

describe('ITAD dashboard role routing', () => {
  it('detects the ITAD role', () => {
    expect(isItadRole('ITAD')).toBe(true);
    expect(isItadRole('Dock Staff')).toBe(false);
  });

  it('shows the ITAD dashboard only for ITAD roles', () => {
    expect(shouldShowItadDashboardForRoles(['ITAD'])).toBe(true);
    expect(shouldShowItadDashboardForRoles(['Dock Staff'])).toBe(false);
    expect(shouldShowItadDashboardForRoles(['Admin'])).toBe(false);
  });

  it('treats dashboard hash routes as the dashboard route', () => {
    expect(isDashboardHashRoute('dashboard')).toBe(true);
    expect(isDashboardHashRoute('#/dashboard')).toBe(true);
    expect(isDashboardHashRoute('orders/191')).toBe(false);
  });
});
