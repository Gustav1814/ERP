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

function candidateUrls(path: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const urls = new Set<string>();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const basePath = inferBasePath();

  if (ENV_BASE) {
    urls.add(`${ENV_BASE}${normalizedPath}`);
    urls.add(`${ENV_BASE}/index.php${normalizedPath}`);
  }

  if (origin) {
    urls.add(`${origin}${normalizedPath}`);
    urls.add(`${origin}/index.php${normalizedPath}`);
    if (basePath) {
      urls.add(`${origin}${basePath}${normalizedPath}`);
      urls.add(`${origin}${basePath}/index.php${normalizedPath}`);
    }
  }

  return [...urls];
}

export async function fetchJson(path: string, init?: RequestInit) {
  const urls = candidateUrls(path);
  let lastError: Error | null = null;

  for (const url of urls) {
    try {
      const res = await fetch(url, withAuthHeader(init));
      if (res.ok) {
        const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
        if (!contentType.includes('application/json')) {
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
      const contentType = res.headers.get('content-type')?.toLowerCase() ?? '';
      if (contentType.includes('application/json')) return res;
      continue;
    }
    if (res.status !== 404) return res;
  }

  return lastRes ?? new Response(null, { status: 500, statusText: 'No API candidate responded' });
}

function withAuthHeader(init?: RequestInit): RequestInit {
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has('Authorization') && typeof window !== 'undefined') {
    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  return {
    ...init,
    headers,
  };
}
