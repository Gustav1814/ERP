export const PORTAL_BASE_PATH = '/portal';
export const PORTAL_LOGIN_ROUTE = 'login';

export function getPortalRouteFromPathname(pathname?: string): string {
  if (typeof window === 'undefined' && pathname == null) return '';
  const current = (pathname ?? window.location.pathname).replace(/\/+$/, '') || '/';
  const base = PORTAL_BASE_PATH.replace(/\/+$/, '');
  if (current === base) return '';
  if (current.startsWith(`${base}/`)) {
    return current.slice(base.length + 1).toLowerCase();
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

export function isPortalLoginRoute(route: string): boolean {
  return route === PORTAL_LOGIN_ROUTE || route === 'portal/login';
}
