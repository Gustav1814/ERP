export const PORTAL_BASE_PATH = '/client-portal';
export const PORTAL_LOGIN_ROUTE = 'login';

/** True when the browser pathname is under the standalone portal app (`/client-portal` or `…/client-portal/…`). */
export function isPortalPathname(pathname?: string): boolean {
  if (typeof window === 'undefined' && pathname == null) return false;
  const current = (pathname ?? window.location.pathname).replace(/\/+$/, '') || '/';
  const base = PORTAL_BASE_PATH.replace(/\/+$/, '') || '/client-portal';
  const normalizedBase = base.startsWith('/') ? base : `/${base}`;
  return current === normalizedBase || current.startsWith(`${normalizedBase}/`);
}

export function getPortalRouteFromPathname(pathname?: string): string {
  if (typeof window === 'undefined' && pathname == null) return '';
  const current = (pathname ?? window.location.pathname).replace(/\/+$/, '') || '/';
  const base = PORTAL_BASE_PATH.replace(/\/+$/, '') || '/client-portal';
  const normalizedBase = base.startsWith('/') ? base : `/${base}`;
  if (current === normalizedBase) return '';
  if (current.startsWith(`${normalizedBase}/`)) {
    return current.slice(normalizedBase.length + 1).toLowerCase();
  }
  return '';
}

export function portalPathForRoute(route: string): string {
  const base = PORTAL_BASE_PATH.replace(/\/+$/, '');
  const segment = route.replace(/^\/+/, '').trim();
  return segment ? `${base}/${segment}` : base;
}

export function navigatePortalRoute(route: string) {
  if (typeof window === 'undefined') return;
  const next = portalPathForRoute(route);
  const current = window.location.pathname.replace(/\/+$/, '') || '/';
  const normalizedNext = next.replace(/\/+$/, '') || '/';
  if (current !== normalizedNext) {
    window.history.pushState({}, '', next);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
}

export function portalLoginUrl(origin?: string): string {
  const baseOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${baseOrigin}${portalPathForRoute(PORTAL_LOGIN_ROUTE)}`;
}

export function parsePortalOrderId(route: string): number | null {
  const match = /^orders\/(\d+)$/.exec(route);
  if (!match) return null;
  const id = Number.parseInt(match[1], 10);
  return Number.isFinite(id) && id > 0 ? id : null;
}

export function legacyPortalHashToPath(hashRoute: string): string | null {
  if (hashRoute !== 'portal' && !hashRoute.startsWith('portal/')) {
    return null;
  }
  const segment = hashRoute === 'portal' ? '' : hashRoute.slice('portal/'.length);
  return portalPathForRoute(segment);
}

/** ERP staff login lives at `#/login` only — never treat it as a legacy portal hash. */
export function isErpAdminLoginHash(hashRoute: string): boolean {
  return hashRoute === 'login' || hashRoute === 'change-password';
}

export function isPortalLoginRoute(route: string): boolean {
  return route === PORTAL_LOGIN_ROUTE || route === 'client-portal/login';
}
