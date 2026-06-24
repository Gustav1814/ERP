import { describe, expect, it } from 'vitest';
import {
  isAdminRole,
  isDashboardHashRoute,
  shouldShowAdminDashboardForRoles,
  shouldShowItadDashboardForRoles,
  shouldShowMarketplaceDashboardForRoles,
  shouldShowSuperAdminDashboardHubForRoles,
} from './erpPermissions';

describe('Admin dashboard role routing', () => {
  it('detects Admin and Super Admin roles', () => {
    expect(isAdminRole('Admin')).toBe(true);
    expect(isAdminRole('Super Admin')).toBe(true);
    expect(isAdminRole('Staff')).toBe(false);
    expect(isAdminRole('ITAD')).toBe(false);
  });

  it('shows the Admin dashboard only for Admin role, not Super Admin', () => {
    expect(shouldShowAdminDashboardForRoles(['Admin'])).toBe(true);
    expect(shouldShowAdminDashboardForRoles(['Super Admin'])).toBe(false);
    expect(shouldShowAdminDashboardForRoles(['Staff'])).toBe(false);
    expect(shouldShowAdminDashboardForRoles(['ITAD'])).toBe(false);
    expect(shouldShowAdminDashboardForRoles(['Marketplace'])).toBe(false);
  });

  it('shows the Super Admin hub only for Super Admin role', () => {
    expect(shouldShowSuperAdminDashboardHubForRoles(['Super Admin'])).toBe(true);
    expect(shouldShowSuperAdminDashboardHubForRoles(['Admin'])).toBe(false);
    expect(shouldShowSuperAdminDashboardHubForRoles(['Staff'])).toBe(false);
    expect(shouldShowSuperAdminDashboardHubForRoles(['ITAD'])).toBe(false);
  });

  it('keeps ITAD and Marketplace dashboard routing unchanged', () => {
    expect(shouldShowItadDashboardForRoles(['ITAD'])).toBe(true);
    expect(shouldShowAdminDashboardForRoles(['ITAD'])).toBe(false);
    expect(shouldShowMarketplaceDashboardForRoles(['Marketplace'])).toBe(true);
    expect(shouldShowAdminDashboardForRoles(['Marketplace'])).toBe(false);
  });

  it('treats dashboard hash routes as the dashboard route', () => {
    expect(isDashboardHashRoute('dashboard')).toBe(true);
    expect(isDashboardHashRoute('#/dashboard')).toBe(true);
    expect(isDashboardHashRoute('users')).toBe(false);
  });
});
