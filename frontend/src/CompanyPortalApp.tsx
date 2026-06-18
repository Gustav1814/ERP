import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  ChevronRight,
  CircleHelp,
  Command,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatedThemeToggler } from '@/src/components/ui/animated-theme-toggler';
import { CompanyPortalProvider, useCompanyPortal } from '@/src/context/CompanyPortalContext';
import CompanyPortalDashboardPage from '@/src/pages/CompanyPortalDashboardPage';
import CompanyPortalLoginPage from '@/src/pages/CompanyPortalLoginPage';
import CompanyPortalOrdersPage from '@/src/pages/CompanyPortalOrdersPage';
import {
  DEFAULT_ACCENT_ID,
  getTheme,
  normalizeAccentId,
  themeToCssVars,
  THEME_ACCENT_KEY,
} from '@/src/theme';
import {
  getPortalRouteFromPathname,
  isPortalLoginRoute,
  navigatePortalRoute,
  parsePortalOrderId,
  PORTAL_LOGIN_ROUTE,
} from '@/src/lib/portalRoutes';

const THEME_KEY = 'erp_theme_mode';
const PORTAL_SIDEBAR_COLLAPSED_KEY = 'erp_portal_sidebar_collapsed';

type PortalNavItem = {
  id: 'dashboard' | 'orders';
  label: string;
  caption: string;
  icon: typeof LayoutDashboard;
  route: string;
};

type PortalSidebarProps = {
  collapsed: boolean;
  mobile?: boolean;
  activeSection: string;
  companyName: string;
  accentId: string;
  accentOptions: { id: string; color: string }[];
  navItems: readonly PortalNavItem[];
  onNavigate: (route: string) => void;
  onLogout: () => void;
  onAccentChange: (accentId: string) => void;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
};

function PortalSidebar({
  collapsed,
  mobile = false,
  activeSection,
  companyName,
  accentId,
  accentOptions,
  navItems,
  onNavigate,
  onLogout,
  onAccentChange,
  onToggleCollapse,
  onCloseMobile,
}: PortalSidebarProps) {
  const isCollapsed = collapsed && !mobile;

  return (
    <div className="portal-sidebar-inner">
      <div className={`portal-sidebar-brand flex items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
        <div className="portal-logo flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.9rem] text-white">
          <Command size={19} strokeWidth={2.2} />
        </div>
        <div className={`portal-sidebar-label min-w-0 flex-1 ${isCollapsed ? '' : 'max-w-[200px] opacity-100'}`}>
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[13px] font-bold text-foreground">Client Suite</p>
            <Sparkles size={11} className="shrink-0 text-accent" />
          </div>
          <p className="truncate text-[10px] text-muted">Private operating workspace</p>
          <span className="portal-sidebar-company-pill mt-1 inline-block max-w-full truncate">
            {companyName}
          </span>
        </div>
        {mobile && onCloseMobile ? (
          <button type="button" onClick={onCloseMobile} className="btn-secondary px-2 py-2">
            <X size={16} />
          </button>
        ) : null}
      </div>

      <div className="portal-sidebar-divider" />

      <p className="portal-sidebar-section-title">Portfolio</p>
      <nav className="space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={isCollapsed ? item.label : undefined}
              onClick={() => onNavigate(item.route)}
              className={`portal-nav-item group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                active ? 'portal-nav-active text-foreground' : 'text-muted hover:text-foreground'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  active ? 'bg-accent text-white shadow-lg' : 'bg-white/[0.045]'
                }`}
              >
                <Icon size={16} />
              </span>
              <span className="portal-sidebar-label min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{item.label}</span>
                <span className="block truncate text-[10px] font-normal opacity-60">{item.caption}</span>
              </span>
              <ChevronRight
                size={13}
                className={`portal-nav-chevron portal-sidebar-label transition ${active ? 'opacity-80' : 'opacity-0 group-hover:opacity-50'}`}
              />
            </button>
          );
        })}
      </nav>

      <div className="portal-sidebar-finish portal-sidebar-expand-only">
        <p className="portal-sidebar-section-title">Appearance</p>
        <div className="portal-sidebar-accent-panel">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-muted">Signature</span>
            <span className="portal-sidebar-live"><span /> Live</span>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            {accentOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-label={`Use ${option.id} accent`}
                onClick={() => onAccentChange(option.id)}
                className={`portal-accent-swatch rounded-full transition duration-300 ${
                  accentId === option.id
                    ? 'is-active'
                    : ''
                }`}
                style={{ background: option.color }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="portal-sidebar-footer mt-auto">
        <div className="portal-sidebar-expand-only portal-session-card">
          <span className="portal-session-icon">
            <ShieldCheck size={14} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="portal-session-dot" />
              <p className="text-[10px] font-semibold text-foreground">Session protected</p>
            </div>
            <p className="mt-0.5 truncate text-[9px] text-muted">Company-scoped access</p>
          </div>
        </div>

        <button
          type="button"
          title={isCollapsed ? 'End secure session' : undefined}
          onClick={onLogout}
          className="portal-sidebar-action"
        >
          <span className="portal-sidebar-action-icon">
            <LogOut size={15} />
          </span>
          <span className="portal-sidebar-label text-xs font-semibold">End secure session</span>
        </button>

        {!mobile && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="portal-sidebar-collapse-btn"
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <span className="portal-sidebar-action-icon">
              {isCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </span>
            <span className="portal-sidebar-label">
              {isCollapsed ? 'Expand' : 'Collapse sidebar'}
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CompanyPortalShell() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(THEME_KEY) === 'dark';
  });
  const [accentId, setAccentId] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_ACCENT_ID;
    return normalizeAccentId(window.localStorage.getItem(THEME_ACCENT_KEY));
  });
  const [portalRoute, setPortalRoute] = useState(() => getPortalRouteFromPathname());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(PORTAL_SIDEBAR_COLLAPSED_KEY) === '1';
  });
  const { authenticated, login, logout, user, dashboard } = useCompanyPortal();

  const t = useMemo(() => getTheme(darkMode, accentId), [darkMode, accentId]);
  const cssVars = useMemo(() => themeToCssVars(t, darkMode), [t, darkMode]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
      document.documentElement.setAttribute('data-erp-theme', darkMode ? 'dark' : 'light');
      Object.entries(cssVars).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, String(value));
      });
      document.body.style.backgroundColor = t.bg;
    }
  }, [darkMode, cssVars, t.bg]);

  useEffect(() => {
    const syncRoute = () => setPortalRoute(getPortalRouteFromPathname());
    window.addEventListener('popstate', syncRoute);
    syncRoute();
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    if (!authenticated) {
      if (!isPortalLoginRoute(portalRoute)) {
        navigatePortalRoute(PORTAL_LOGIN_ROUTE);
        setPortalRoute(PORTAL_LOGIN_ROUTE);
      }
      return;
    }
    if (isPortalLoginRoute(portalRoute)) {
      navigatePortalRoute('');
      setPortalRoute('');
    }
  }, [authenticated, portalRoute]);

  const selectedOrderId = parsePortalOrderId(portalRoute);
  const activeSection =
    portalRoute === 'orders' || portalRoute.startsWith('orders/') ? 'orders' : 'dashboard';

  const handleLogin = async (email: string, password: string) => {
    try {
      await login(email, password);
      navigatePortalRoute('');
      setPortalRoute('');
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Unable to sign in.';
    }
  };

  const handleLogout = () => {
    logout();
    navigatePortalRoute(PORTAL_LOGIN_ROUTE);
    setPortalRoute(PORTAL_LOGIN_ROUTE);
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(PORTAL_SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      }
      return next;
    });
  };

  if (!authenticated || isPortalLoginRoute(portalRoute)) {
    return (
      <CompanyPortalLoginPage
        darkMode={darkMode}
        accentId={accentId}
        onLogin={handleLogin}
        onToggleTheme={() => setDarkMode((value) => !value)}
      />
    );
  }

  const navItems: readonly PortalNavItem[] = [
    { id: 'dashboard', label: 'Overview', caption: 'Company intelligence', icon: LayoutDashboard, route: '' },
    { id: 'orders', label: 'Orders', caption: 'Track every engagement', icon: Package, route: 'orders' },
  ];

  const accentOptions = [
    { id: 'sapphire', color: '#7195ff' },
    { id: 'violet', color: '#a778ff' },
    { id: 'cyan', color: '#23c9e8' },
    { id: 'emerald', color: '#27c98b' },
    { id: 'rose', color: '#f26886' },
  ];

  const companyName = user?.company?.name ?? dashboard?.company?.name ?? 'Company workspace';
  const userInitials = (user?.name ?? 'CP')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const handleNavigate = (route: string) => {
    navigatePortalRoute(route);
    setPortalRoute(route);
  };

  const sidebarProps: Omit<PortalSidebarProps, 'mobile' | 'onCloseMobile'> = {
    collapsed: sidebarCollapsed,
    activeSection,
    companyName,
    accentId,
    accentOptions,
    navItems,
    onNavigate: handleNavigate,
    onLogout: handleLogout,
    onAccentChange: (nextAccentId) => {
      setAccentId(nextAccentId);
      window.localStorage.setItem(THEME_ACCENT_KEY, nextAccentId);
    },
    onToggleCollapse: toggleSidebarCollapsed,
  };

  return (
    <div
      className="portal-shell relative flex h-dvh min-h-0 w-full overflow-hidden"
      data-erp-theme={darkMode ? 'dark' : 'light'}
      style={{ ...cssVars, backgroundColor: t.bg, color: t.text }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: darkMode
            ? [
                `radial-gradient(ellipse 1000px 700px at 12% 0%, ${t.meshAccent}, transparent 58%)`,
                `radial-gradient(ellipse 760px 520px at 88% 100%, ${t.meshSecondary}, transparent 56%)`,
              ].join(', ')
            : [
                `radial-gradient(ellipse 900px 620px at 70% -10%, color-mix(in srgb, ${t.accent} 16%, transparent), transparent 52%)`,
                `radial-gradient(ellipse 700px 500px at 8% 100%, color-mix(in srgb, ${t.accent} 8%, transparent), transparent 56%)`,
              ].join(', '),
        }}
      />

      <div className="portal-aurora portal-aurora-one" />
      <div className="portal-aurora portal-aurora-two" />
      <div className="portal-grid pointer-events-none absolute inset-0 opacity-50" />

      <aside
        className={`portal-sidebar relative z-10 hidden h-full min-h-0 shrink-0 overflow-hidden backdrop-blur-2xl lg:flex lg:flex-col ${
          sidebarCollapsed ? 'portal-sidebar-collapsed' : ''
        }`}
      >
        <PortalSidebar {...sidebarProps} />
      </aside>

      {mobileNavOpen ? (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden" onClick={() => setMobileNavOpen(false)} />
          <aside className="portal-sidebar portal-sidebar-drawer fixed left-0 top-0 z-50 h-dvh min-h-0 overflow-hidden backdrop-blur-2xl lg:hidden">
            <PortalSidebar
              {...sidebarProps}
              mobile
              collapsed={false}
              onCloseMobile={() => setMobileNavOpen(false)}
              onNavigate={(route) => {
                handleNavigate(route);
                setMobileNavOpen(false);
              }}
            />
          </aside>
        </>
      ) : null}

      <div className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="portal-topbar mx-3 mt-3 flex shrink-0 items-center justify-between gap-4 rounded-[1.35rem] border px-3 py-3 backdrop-blur-2xl lg:mx-6 lg:mt-6 lg:px-5">
          <div className="flex items-center gap-3">
            <button type="button" className="btn-secondary px-2 py-2 lg:hidden" onClick={() => setMobileNavOpen(true)}>
              <Menu size={16} />
            </button>
            <button
              type="button"
              className="portal-icon-button hidden lg:flex"
              onClick={toggleSidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
            <div className="hidden sm:block">
              <p className="text-[13px] font-semibold text-foreground">
                {activeSection === 'orders' ? 'Order Portfolio' : 'Executive Overview'}
              </p>
              <p className="text-[10px] text-muted">A private operating view for your account</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="portal-icon-button hidden sm:flex" aria-label="Help">
              <CircleHelp size={15} />
            </button>
            <button type="button" className="portal-icon-button relative hidden sm:flex" aria-label="Notifications">
              <Bell size={15} />
              {(dashboard?.metrics?.needs_attention ?? 0) > 0 ? <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber ring-2 ring-card" /> : null}
            </button>
            <AnimatedThemeToggler
              darkMode={darkMode}
              setDarkMode={setDarkMode}
              glassBorder={t.glassBorder}
              inputBg={t.inputBg}
              cardShine={t.cardShadow}
              textSecondary={t.textSecondary}
            />
            <div className="ml-1 flex items-center gap-2 border-l border-border/70 pl-3">
              <div className="portal-avatar flex h-9 w-9 items-center justify-center rounded-xl text-[11px] font-bold text-white">
                {userInitials || 'CP'}
              </div>
              <div className="hidden max-w-32 sm:block">
                <p className="truncate text-[11px] font-semibold text-foreground">{user?.name ?? 'Portal user'}</p>
                <p className="truncate text-[9px] text-muted">{user?.role || 'Company account'}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="portal-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-10 pt-5 lg:px-6 lg:pt-6">
          <div className="portal-luxe-shell">
          {activeSection === 'orders' ? (
            <CompanyPortalOrdersPage
              selectedOrderId={selectedOrderId}
              onSelectOrder={(orderId) => {
                const route = orderId ? `orders/${orderId}` : 'orders';
                navigatePortalRoute(route);
                setPortalRoute(route);
              }}
            />
          ) : (
            <CompanyPortalDashboardPage
              t={t}
              onNavigateOrders={() => {
                navigatePortalRoute('orders');
                setPortalRoute('orders');
              }}
              onOpenOrder={(orderId) => {
                const route = `orders/${orderId}`;
                navigatePortalRoute(route);
                setPortalRoute(route);
              }}
            />
          )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default function CompanyPortalApp() {
  return (
    <CompanyPortalProvider>
      <CompanyPortalShell />
    </CompanyPortalProvider>
  );
}
