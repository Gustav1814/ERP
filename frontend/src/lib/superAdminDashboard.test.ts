import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readSuperAdminDashboardView,
  superAdminDashboardSkipsCompaniesAutoLoad,
  SUPER_ADMIN_DASHBOARD_VIEW_KEY,
  writeSuperAdminDashboardView,
} from './superAdminDashboard';

describe('superAdminDashboard persistence', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          storage.set(key, value);
        },
        removeItem: (key: string) => {
          storage.delete(key);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to dock when nothing is stored', () => {
    expect(readSuperAdminDashboardView()).toBe('dock');
  });

  it('round-trips a stored view', () => {
    writeSuperAdminDashboardView('itad');
    expect(readSuperAdminDashboardView()).toBe('itad');
    writeSuperAdminDashboardView('marketplace');
    expect(readSuperAdminDashboardView()).toBe('marketplace');
  });

  it('falls back to dock for invalid stored values', () => {
    storage.set(SUPER_ADMIN_DASHBOARD_VIEW_KEY, 'invalid');
    expect(readSuperAdminDashboardView()).toBe('dock');
  });

  it('always skips companies auto-load in the hub', () => {
    expect(superAdminDashboardSkipsCompaniesAutoLoad('dock')).toBe(true);
    expect(superAdminDashboardSkipsCompaniesAutoLoad('admin')).toBe(true);
  });
});
