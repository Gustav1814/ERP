import { describe, expect, it } from 'vitest';
import {
  isDashboardHashRoute,
  isMarketplaceRole,
  shouldShowItadDashboardForRoles,
  shouldShowMarketplaceDashboardForRoles,
} from './erpPermissions';

describe('Marketplace dashboard role routing', () => {
  it('detects the Marketplace role', () => {
    expect(isMarketplaceRole('Marketplace')).toBe(true);
    expect(isMarketplaceRole('ITAD')).toBe(false);
  });

  it('shows the Marketplace dashboard only for Marketplace roles', () => {
    expect(shouldShowMarketplaceDashboardForRoles(['Marketplace'])).toBe(true);
    expect(shouldShowMarketplaceDashboardForRoles(['ITAD'])).toBe(false);
    expect(shouldShowMarketplaceDashboardForRoles(['Dock Staff'])).toBe(false);
  });

  it('keeps ITAD dashboard routing unchanged', () => {
    expect(shouldShowItadDashboardForRoles(['ITAD'])).toBe(true);
    expect(shouldShowMarketplaceDashboardForRoles(['ITAD'])).toBe(false);
  });

  it('treats dashboard hash routes as the dashboard route', () => {
    expect(isDashboardHashRoute('dashboard')).toBe(true);
    expect(isDashboardHashRoute('#/dashboard')).toBe(true);
    expect(isDashboardHashRoute('marketplace/processed')).toBe(false);
  });
});
