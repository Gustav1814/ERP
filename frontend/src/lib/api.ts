const ENV_BASE = (import.meta.env.VITE_ERP_API_BASE_URL ?? '').replace(/\/+$/, '');
const AUTH_TOKEN_KEY = 'erp_auth_token';

function inferBasePath() {
  if (typeof window === 'undefined') return '';
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (!parts.length) return '';
  const last = parts[parts.length - 1];
  const dirParts = last.includes('.') ? parts.slice(0, -1) : parts;
  return dirParts.length ? `/${dirParts.join('/')}` : '';
}

function candidateUrls(path: string): string[] {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const basePath = inferBasePath();
  const ordered: string[] = [];
  const seen = new Set<string>();
  const push = (u: string) => {
    if (seen.has(u)) return;
    seen.add(u);
    ordered.push(u);
  };

  if (ENV_BASE) {
    push(`${ENV_BASE}${normalizedPath}`);
    push(`${ENV_BASE}/index.php${normalizedPath}`);
  }

  if (origin) {
    // Subfolder installs (e.g. XAMPP /ERP/public/): same-origin + basePath before bare /api/…
    if (basePath) {
      push(`${origin}${basePath}${normalizedPath}`);
      push(`${origin}${basePath}/index.php${normalizedPath}`);
    }
    push(`${origin}${normalizedPath}`);
    push(`${origin}/index.php${normalizedPath}`);
  }

  return ordered;
}

/** Treat typical JSON API responses as JSON (includes `+json` vendor types). */
function isLikelyJsonResponse(contentType: string): boolean {
  const c = contentType.toLowerCase();
  if (!c) return false;
  if (c.includes('application/json') || c.includes('text/json')) return true;
  return /\+json\b/i.test(c);
}

/** True when body matches Laravel JSON API envelope (not arbitrary `{}` from a SPA shell). */
function looksLikeLaravelApiJson(payload: unknown): boolean {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    ('status' in payload || 'data' in payload || 'message' in payload || 'errors' in payload)
  );
}

export async function fetchJson(path: string, init?: RequestInit) {
  const urls = candidateUrls(path);
  let lastError: Error | null = null;

  for (const url of urls) {
    try {
      const res = await fetch(url, withAuthHeader(init));
      if (res.ok) {
        const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
        if (!isLikelyJsonResponse(contentType)) {
          continue;
        }
        return await res.json();
      }
      if (res.status === 404) continue;
      throw new Error(`Request failed: ${res.status}`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Network error');
    }
  }

  throw lastError ?? new Error(`Request failed for ${path}`);
}

export async function fetchWithFallback(path: string, init?: RequestInit) {
  const urls = candidateUrls(path);
  let lastRes: Response | null = null;

  for (const url of urls) {
    const res = await fetch(url, withAuthHeader(init));
    lastRes = res;
    if (res.ok) {
      if (init?.body instanceof FormData) {
        return res;
      }
      const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
      if (isLikelyJsonResponse(contentType)) return res;
      continue;
    }
    if (res.status !== 404) return res;
  }

  return lastRes ?? new Response(null, { status: 500, statusText: 'No API candidate responded' });
}

/** Result from {@link postFormDataExpectJson}. Body is pre-parsed to avoid double-read issues. */
export type FormDataPostResult = {
  ok: boolean;
  status: number;
  json: Record<string, unknown>;
};

/**
 * POST multipart FormData to the API and return the first response that looks like our Laravel JSON.
 */
export async function postFormDataExpectJson(path: string, formData: FormData): Promise<FormDataPostResult> {
  const urls = candidateUrls(path);

  for (const url of urls) {
    let res: Response;
    try {
      res = await fetch(url, withAuthHeader({
        method: 'POST',
        body: formData,
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      }));
    } catch {
      continue;
    }

    if (res.status === 404) {
      continue;
    }

    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = (await res.json()) as Record<string, unknown>;
    } catch {
      // body is HTML or plain text
    }

    if (!res.ok) {
      return { ok: false, status: res.status, json: parsed ?? {} };
    }

    const ct = res.headers.get('content-type')?.toLowerCase() ?? '';
    if (parsed && (isLikelyJsonResponse(ct) || looksLikeLaravelApiJson(parsed))) {
      return { ok: true, status: res.status, json: parsed };
    }
  }

  return {
    ok: false,
    status: 502,
    json: {
      message:
        'Upload could not reach the ERP API. If the app runs in a subfolder (e.g. /ERP/public), set VITE_ERP_API_BASE_URL in .env to your Laravel public URL, rebuild the frontend, and run php artisan storage:link.',
    },
  };
}

function withAuthHeader(init?: RequestInit): RequestInit {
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

  if (!headers['Authorization'] && !headers['authorization'] && typeof window !== 'undefined') {
    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  return {
    ...init,
    headers,
  };
}
