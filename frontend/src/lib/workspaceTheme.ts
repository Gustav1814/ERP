import { fetchJson, fetchWithFallback } from '@/src/lib/api';
import { normalizeAccentId } from '@/src/theme';

export type WorkspaceThemeMode = 'light' | 'dark';

export type WorkspaceTheme = {
  accent_id: string;
  theme_mode: WorkspaceThemeMode;
};

export function normalizeWorkspaceThemeMode(mode: unknown): WorkspaceThemeMode {
  return String(mode ?? '').trim().toLowerCase() === 'dark' ? 'dark' : 'light';
}

export function parseWorkspaceThemePayload(json: unknown): WorkspaceTheme | null {
  const data = (json as { data?: WorkspaceTheme } | null)?.data;
  if (!data || typeof data !== 'object') return null;

  return {
    accent_id: normalizeAccentId(data.accent_id),
    theme_mode: normalizeWorkspaceThemeMode(data.theme_mode),
  };
}

export async function fetchWorkspaceTheme(): Promise<WorkspaceTheme | null> {
  try {
    const json = await fetchJson('/api/v1/workspace/theme');
    return parseWorkspaceThemePayload(json);
  } catch {
    return null;
  }
}

export async function saveWorkspaceTheme(theme: WorkspaceTheme): Promise<WorkspaceTheme | null> {
  const res = await fetchWithFallback('/api/v1/workspace/theme', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accent_id: normalizeAccentId(theme.accent_id),
      theme_mode: normalizeWorkspaceThemeMode(theme.theme_mode),
    }),
  });

  if (!res.ok) {
    throw new Error('Unable to save workspace theme.');
  }

  const json = await res.json().catch(() => null);
  return parseWorkspaceThemePayload(json);
}
