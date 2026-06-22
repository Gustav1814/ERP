import { candidateUrls, fetchWithFallback, resolveApiUrl } from '@/src/lib/api';

export const PORTAL_AUTH_FLAG_KEY = 'erp_portal_auth_flag';
export const PORTAL_AUTH_TOKEN_KEY = 'erp_portal_auth_token';

function withPortalAuthHeader(init?: RequestInit): RequestInit {
  const headers: Record<string, string> = {};

  if (init?.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((value, key) => {
        headers[key] = value;
      });
    } else if (Array.isArray(init.headers)) {
      init.headers.forEach(([key, value]) => {
        headers[key] = value;
      });
    } else {
      Object.assign(headers, init.headers);
    }
  }

  if (!headers.Authorization && !headers.authorization && typeof window !== 'undefined') {
    const token = window.localStorage.getItem(PORTAL_AUTH_TOKEN_KEY);
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  if (!headers.Accept && !headers.accept) {
    headers.Accept = 'application/json';
  }

  return { ...init, headers };
}

export async function fetchPortalJson(path: string, init?: RequestInit) {
  const urls = candidateUrls(path);
  let lastError: Error | null = null;

  for (const url of urls) {
    let res: Response;
    try {
      res = await fetch(url, withPortalAuthHeader(init));
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Network error');
      continue;
    }

    if (res.ok) {
      const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
      if (!contentType.includes('json')) continue;
      return await res.json();
    }

    const body = await res.json().catch(() => ({}));
    if (res.status === 404) continue;
    const message =
      typeof body?.message === 'string' && body.message.trim()
        ? body.message
        : `Request failed: ${res.status} (${path})`;
    throw new Error(message);
  }

  throw lastError ?? new Error(`Request failed for ${path}`);
}

export async function portalLogin(email: string, password: string) {
  const response = await fetchWithFallback('/api/v1/company-portal/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string' ? payload.message : 'Invalid portal credentials.',
    );
  }

  const token = String(payload?.token ?? '').trim();
  if (!token) {
    throw new Error('Login failed. Missing auth token.');
  }

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(PORTAL_AUTH_FLAG_KEY, '1');
    window.localStorage.setItem(PORTAL_AUTH_TOKEN_KEY, token);
  }

  return payload?.data ?? null;
}

export function clearPortalAuth() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(PORTAL_AUTH_FLAG_KEY);
  window.localStorage.removeItem(PORTAL_AUTH_TOKEN_KEY);
  window.localStorage.removeItem('erp_portal_auth_me');
}

export function isPortalAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.localStorage.getItem(PORTAL_AUTH_FLAG_KEY) === '1' &&
    !!window.localStorage.getItem(PORTAL_AUTH_TOKEN_KEY)
  );
}

export function portalApiUrl(path: string): string {
  return resolveApiUrl(path);
}
