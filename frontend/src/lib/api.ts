const ENV_BASE = (import.meta.env.VITE_ERP_API_BASE_URL ?? '').replace(/\/+$/, '');
const AUTH_TOKEN_KEY = 'erp_auth_token';

/** Which candidate URL index worked last (same ordering as {@link buildCandidateUrlList}). Speeds up all later requests. */
const CANDIDATE_IX_SESSION_KEY = 'erp_api_working_candidate_ix';

/** Hash-routed ERP screens that may appear as the last URL path segment in subfolder installs. */
const SPA_PATH_SEGMENTS = new Set([
  'login',
  'dashboard',
  'companies',
  'orders',
  'devices',
  'marketplace',
  'marketplace-pending-processing',
  'marketplace-processed',
  'marketplace-listed',
  'marketplace-sold',
  'marketplace-returns',
  'marketplace-lost',
  'serialization',
  'inhouse-services',
  'reporting',
  'generative-ai-reporting',
  'users',
  'activity',
  'tokens',
  'idempotency',
  'push',
  'mapping',
  'calendar',
  'barcode-printer',
  'settings',
  'change-password',
  'portal',
]);

function inferBasePath() {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';

  const buildIdx = pathname.indexOf('/build');
  if (buildIdx > 0) {
    return pathname.slice(0, buildIdx);
  }

  const parts = pathname.split('/').filter(Boolean);
  if (!parts.length) return '';

  let end = parts.length;
  const last = parts[end - 1] ?? '';
  if (last.includes('.')) {
    end -= 1;
  } else if (SPA_PATH_SEGMENTS.has(last.toLowerCase())) {
    end -= 1;
  }

  if (end <= 0) return '';
  return `/${parts.slice(0, end).join('/')}`;
}

/** Canonical ordered list of API base URLs to try for this path (not session-reordered). */
function buildCandidateUrlList(path: string): string[] {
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
  } else if (origin) {
    if (basePath) {
      push(`${origin}${basePath}${normalizedPath}`);
      push(`${origin}${basePath}/index.php${normalizedPath}`);
    }
    push(`${origin}${normalizedPath}`);
    push(`${origin}/index.php${normalizedPath}`);
  }

  return ordered;
}

function prioritizeCandidateUrls(raw: string[]): string[] {
  if (typeof sessionStorage === 'undefined') return raw;
  const stored = sessionStorage.getItem(CANDIDATE_IX_SESSION_KEY);
  if (stored == null) return raw;
  const ix = Number.parseInt(stored, 10);
  if (!Number.isFinite(ix) || ix < 0 || ix >= raw.length) return raw;
  const winner = raw[ix];
  return [winner, ...raw.filter((_, i) => i !== ix)];
}

function rememberCandidateIndexFromUrl(raw: string[], urlThatWorked: string) {
  if (typeof sessionStorage === 'undefined') return;
  const ix = raw.indexOf(urlThatWorked);
  if (ix >= 0) {
    sessionStorage.setItem(CANDIDATE_IX_SESSION_KEY, String(ix));
  }
}

/** Same-origin / ENV candidates for this path, with last-known-good candidate tried first. */
export function candidateUrls(path: string): string[] {
  return prioritizeCandidateUrls(buildCandidateUrlList(path));
}

/** Resolved URL for an API path (subfolder apps + optional `VITE_ERP_API_BASE_URL`). */
export function resolveApiUrl(apiPath: string): string {
  const path = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const urls = candidateUrls(path);
  if (urls.length > 0) {
    return urls[0];
  }
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${path}`;
  }
  return path;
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

function shouldStopCandidateProbe(status: number): boolean {
  return status === 401 || status === 403 || status === 419 || status === 429 || status >= 500;
}

async function readJsonBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function httpStatusErrorMessage(status: number, body: unknown, path: string): string {
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const message = typeof payload?.message === 'string' ? payload.message : '';
  if (status === 429 || /too many attempts/i.test(message)) {
    return 'Too many requests. Wait about a minute, then refresh the page and try again.';
  }
  if (message.trim()) return message;
  return `Request failed: ${status} (${path})`;
}

export async function fetchJson(path: string, init?: RequestInit) {
  const raw = buildCandidateUrlList(path);
  const urls = prioritizeCandidateUrls(raw);
  let lastError: Error | null = null;

  for (const url of urls) {
    try {
      const res = await fetch(url, withAuthHeader(init));
      if (res.ok) {
        const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
        if (!isLikelyJsonResponse(contentType)) {
          continue;
        }
        rememberCandidateIndexFromUrl(raw, url);
        return await res.json();
      }
      const body = await readJsonBody(res);
      if (res.status === 404) continue;
      if (shouldStopCandidateProbe(res.status)) {
        throw new Error(httpStatusErrorMessage(res.status, body, path));
      }
      throw new Error(httpStatusErrorMessage(res.status, body, path));
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Network error');
      if (lastError.message.includes('Too many requests')) {
        throw lastError;
      }
    }
  }

  throw lastError ?? new Error(`Request failed for ${path}`);
}

export async function fetchWithFallback(path: string, init?: RequestInit) {
  const raw = buildCandidateUrlList(path);
  const urls = prioritizeCandidateUrls(raw);
  let lastRes: Response | null = null;

  for (const url of urls) {
    const res = await fetch(url, withAuthHeader(init));
    lastRes = res;
    if (res.ok) {
      if (init?.body instanceof FormData) {
        rememberCandidateIndexFromUrl(raw, url);
        return res;
      }
      const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
      if (isLikelyJsonResponse(contentType)) {
        rememberCandidateIndexFromUrl(raw, url);
        return res;
      }
      continue;
    }
    if (res.status !== 404 && res.status !== 405) return res;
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
 *
 * Only retries on 404 or network failure. If a URL returns 2xx but non-JSON (e.g. SPA HTML), we stop —
 * retrying would POST again and could hit Laravel multiple times, duplicating uploads.
 */
export async function postFormDataExpectJson(path: string, formData: FormData): Promise<FormDataPostResult> {
  const raw = buildCandidateUrlList(path);
  const urls = prioritizeCandidateUrls(raw);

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
      rememberCandidateIndexFromUrl(raw, url);
      return { ok: true, status: res.status, json: parsed };
    }

    return {
      ok: false,
      status: res.status,
      json: {
        message:
          'The server returned a non-JSON response for this upload. If the app runs in a subfolder (e.g. /ERP/public), set VITE_ERP_API_BASE_URL in .env to your Laravel public URL and rebuild the frontend.',
      },
    };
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

/**
 * PUT a blob to a presigned S3 URL (browser → storage). No ERP `Authorization` header; auth is in the URL query string.
 */
export async function putBlobToPresignedUrl(
  url: string,
  body: Blob,
  headers: Record<string, string>,
): Promise<void> {
  const res = await fetch(url, {
    method: 'PUT',
    body,
    headers,
    mode: 'cors',
    credentials: 'omit',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      text.trim() ||
        `Direct upload failed (${String(res.status)} ${res.statusText})`.trim(),
    );
  }
}

/** Laravel validation / throttle message from a JSON error body. */
export function extractApiErrorMessage(errorData: unknown, fallback: string): string {
  const payload =
    errorData && typeof errorData === 'object' ? (errorData as Record<string, unknown>) : null;
  const message = typeof payload?.message === 'string' ? payload.message : '';
  const errors =
    payload?.errors && typeof payload.errors === 'object'
      ? (payload.errors as Record<string, unknown>)
      : null;
  if (!errors) {
    if (/too many attempts/i.test(message)) {
      return 'Too many requests. Wait about a minute, then try Save or Lock again.';
    }
    return message || fallback;
  }
  const firstFieldErrors = Object.values(errors).find(
    (value) => Array.isArray(value) && value.length > 0,
  ) as string[] | undefined;
  const firstDetail = firstFieldErrors?.[0];
  if (typeof firstDetail === 'string' && firstDetail.trim()) {
    return firstDetail;
  }
  if (/too many attempts/i.test(message)) {
    return 'Too many requests. Wait about a minute, then try Save or Lock again.';
  }
  return message || fallback;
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

  if (!headers['Accept'] && !headers['accept']) {
    headers['Accept'] = 'application/json';
  }

  return {
    ...init,
    headers,
  };
}
