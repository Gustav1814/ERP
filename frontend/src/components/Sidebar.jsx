import { useEffect, useRef, useState } from 'react';
import { isInboundSidebarNavId } from '@/src/lib/inboundNav';
import {
  BarChart3, Building2, ChevronDown, ChevronLeft, ChevronRight, GitMerge, Key,
  LayoutDashboard, ListOrdered, Monitor, Palette, ScrollText, Settings, Shield, Store, Users, Warehouse, Workflow, X,
  Sparkles,
} from 'lucide-react';

const iconMap = {
  dashboard: LayoutDashboard,
  reporting: BarChart3,
  'generative-ai-reporting': Sparkles,
  companies: Building2,
  orders: ListOrdered,
  devices: Monitor,
  marketplace: Store,
  serialization: Warehouse,
  'inbound-asset-processing': Warehouse,
  'inhouse-svc-itad-serialization': Warehouse,
  inhouse: Workflow,
  'inhouse-root': Workflow,
  tokens: Key,
  idempotency: Shield,
  push: Workflow,
  mapping: GitMerge,
  settings: Settings,
  themes: Palette,
  users: Users,
  activity: ScrollText,
};

const DESKTOP_PIN_KEY = 'erp_sidebar_desktop_pinned';

function NavCountBadge({ count, collapsed = false }) {
  const safeCount = Math.max(0, Number(count) || 0);
  if (safeCount <= 0) return null;

  const label = safeCount > 99 ? '99+' : String(safeCount);

  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-red-500 font-bold text-white ${
        collapsed
          ? 'absolute -right-0.5 -top-0.5 h-4 min-w-4 px-0.5 text-[9px] leading-none'
          : 'ml-auto h-5 min-w-5 px-1.5 text-[10px] leading-none'
      }`}
      aria-label={`${label} returned today`}
    >
      {label}
    </span>
  );
}

function navItemIsActive(item, activeNav) {
  if (item.id === activeNav) return true;
  return item.children?.some((child) => navItemIsActive(child, activeNav)) ?? false;
}

function ancestorIdsForNav(items, activeNav, ancestors = []) {
  for (const item of items) {
    if (item.id === activeNav) return ancestors;
    if (item.children?.length) {
      const found = ancestorIdsForNav(item.children, activeNav, [...ancestors, item.id]);
      if (found) return found;
    }
  }
  return null;
}

function firstLeafId(item) {
  if (!item.children?.length) return item.id;
  return firstLeafId(item.children[0]);
}

function expandInboundRoot(navItems, setExpandedGroups) {
  const inbound = navItems.find((i) => i.id === 'inbound-asset-processing');
  if (!inbound) return;
  setExpandedGroups((prev) => {
    const next = new Set(prev);
    next.add('inbound-asset-processing');
    return next;
  });
}

/**
 * @param {'desktop' | 'drawer'} layout — drawer is always full width (mobile overlay); desktop uses hover rail + pin toggle.
 */
export default function Sidebar({ navItems, activeNav, setActiveNav, t, layout = 'desktop' }) {
  const isDrawer = layout === 'drawer';
  const hoverCooldownUntil = useRef(0);
  const hoverLeaveTimer = useRef(null);

  const [lockedOpen, setLockedOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (isDrawer) return false;
    return window.localStorage.getItem(DESKTOP_PIN_KEY) === '1';
  });
  const [hoverInside, setHoverInside] = useState(false);

  const sidebarExpanded = isDrawer || lockedOpen || hoverInside;
  const collapsed = !sidebarExpanded;

  useEffect(() => {
    if (isDrawer || typeof window === 'undefined') return;
    window.localStorage.setItem(DESKTOP_PIN_KEY, lockedOpen ? '1' : '0');
  }, [lockedOpen, isDrawer]);

  useEffect(() => {
    return () => {
      if (hoverLeaveTimer.current != null) {
        window.clearTimeout(hoverLeaveTimer.current);
      }
    };
  }, []);

  const [expandedGroups, setExpandedGroups] = useState(() => {
    const ids = ancestorIdsForNav(navItems, activeNav);
    return ids ? new Set(ids) : new Set();
  });
  const prevActiveNavRef = useRef(activeNav);

  useEffect(() => {
    const prevNav = prevActiveNavRef.current;
    prevActiveNavRef.current = activeNav;

    const wasInbound = isInboundSidebarNavId(prevNav);
    const nowInbound = isInboundSidebarNavId(activeNav);
    const ids = ancestorIdsForNav(navItems, activeNav);

    setExpandedGroups((prev) => {
      const next = new Set(prev);
      ids?.forEach((id) => next.add(id));
      if (nowInbound && !wasInbound) {
        next.add('inbound-asset-processing');
      }
      return next;
    });
  }, [activeNav, navItems]);

  const toggleGroup = (groupId) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const handlePointerEnter = () => {
    if (isDrawer) return;
    if (hoverLeaveTimer.current != null) {
      window.clearTimeout(hoverLeaveTimer.current);
      hoverLeaveTimer.current = null;
    }
    if (typeof Date !== 'undefined' && Date.now() < hoverCooldownUntil.current) return;
    setHoverInside(true);
  };

  /** Short debounce avoids flicker when the pointer grazes gaps between nav rows (Windows + Mac). */
  const handlePointerLeave = () => {
    if (isDrawer) return;
    if (hoverLeaveTimer.current != null) window.clearTimeout(hoverLeaveTimer.current);
    hoverLeaveTimer.current = window.setTimeout(() => {
      hoverLeaveTimer.current = null;
      setHoverInside(false);
    }, 140);
  };

  const togglePinSidebar = () => {
    if (isDrawer) return;
    if (hoverLeaveTimer.current != null) {
      window.clearTimeout(hoverLeaveTimer.current);
      hoverLeaveTimer.current = null;
    }
    if (lockedOpen) {
      setLockedOpen(false);
      setHoverInside(false);
      hoverCooldownUntil.current = Date.now() + 420;
    } else {
      setLockedOpen(true);
    }
  };

  const renderNavButton = (item, { depth = 0 } = {}) => {
    const Icon = iconMap[item.id] || BarChart3;
    const active = activeNav === item.id;
    const isChild = depth > 0;
    const pl = depth === 1 ? 'pl-9' : depth >= 2 ? 'pl-12' : '';

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveNav(item.id)}
        title={collapsed ? item.label : undefined}
        className={`erp-sidebar-nav-row ${active ? 'is-active' : ''} ${isChild ? 'is-child' : ''} group flex w-full items-center rounded-xl text-left text-[13px] font-medium transition-all duration-200 ${
          collapsed ? 'justify-center px-0 py-2.5' : `gap-2.5 py-2 ${isChild ? `${pl} pr-3` : 'px-3'}`
        } ${
          active
            ? 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_22%,transparent)] hover:brightness-[1.04]'
            : 'text-[color:var(--sb-muted)] hover:bg-[color:var(--sb-hover)] hover:text-[color:var(--sb-text)] hover:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_12%,transparent)]'
        }`}
        style={
          active
            ? {
                color: t.sidebarText,
                backgroundColor: t.bgSidebarActive,
              }
            : undefined
        }
      >
        {!isChild && (
          <div
            className={`erp-sidebar-nav-icon relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
              active ? '' : 'group-hover:bg-[color:var(--sb-hover-icon)]'
            }`}
            style={{ backgroundColor: active ? `${t.accent}20` : undefined }}
          >
            <Icon size={16} strokeWidth={active ? 2.2 : 1.75} />
            {collapsed ? <NavCountBadge count={item.badge} collapsed /> : null}
          </div>
        )}
        {!collapsed && (
          <>
            <span className="flex-1 truncate">{item.label}</span>
            <NavCountBadge count={item.badge} />
            {active && !item.badge ? (
              <div className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.accent }} />
            ) : null}
          </>
        )}
      </button>
    );
  };

  const renderNavEntry = (item, depth) => {
    if (item.children?.length) {
      const Icon = iconMap[item.id] || BarChart3;
      const groupOpen = expandedGroups.has(item.id);
      const isExactActive = item.id === activeNav;
      const hasActiveDescendant = !isExactActive && navItemIsActive(item, activeNav);
      const isServiceSubgroup = depth > 0;
      const childrenAreOnlyLeaves = item.children.every((c) => !c.children?.length);
      const isNestedMenuRoot =
        depth === 0 && item.children.some((c) => c.children?.length) && !childrenAreOnlyLeaves;
      /** Only top-level sections (e.g. Serialization) get parent highlight; inhouse service headers never do. */
      const showFullHighlight = childrenAreOnlyLeaves
        ? false
        : isNestedMenuRoot
          ? isExactActive
          : isExactActive || hasActiveDescendant;

      return (
        <div key={item.id}>
          <button
            type="button"
            onClick={() => {
              if (collapsed) {
                setActiveNav(firstLeafId(item));
                return;
              }
              if (item.id === 'inbound-asset-processing') {
                if (expandedGroups.has('inbound-asset-processing')) {
                  setExpandedGroups((prev) => {
                    const next = new Set(prev);
                    next.delete('inbound-asset-processing');
                    return next;
                  });
                } else {
                  expandInboundRoot(navItems, setExpandedGroups);
                  setActiveNav('inbound-asset-processing');
                }
                return;
              }
              toggleGroup(item.id);
            }}
            title={collapsed ? item.label : undefined}
            className={`erp-sidebar-nav-row ${showFullHighlight ? 'is-active' : ''} ${hasActiveDescendant ? 'has-active-descendant' : ''} ${isServiceSubgroup ? 'is-service-subgroup' : ''} group flex w-full items-center rounded-xl text-left font-medium transition-all duration-200 ${
              isServiceSubgroup ? 'py-1.5 text-[12px]' : 'py-2 text-[13px]'
            } ${collapsed ? 'justify-center px-0' : `${isServiceSubgroup ? 'pl-7 pr-3' : 'gap-2.5 px-3'}`} ${
              showFullHighlight
                ? 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_22%,transparent)] hover:brightness-[1.04]'
                : hasActiveDescendant && isNestedMenuRoot
                  ? 'text-[color:var(--sb-text)]'
                  : 'text-[color:var(--sb-muted)] hover:bg-[color:var(--sb-hover)] hover:text-[color:var(--sb-text)]'
            }`}
            style={
              showFullHighlight
                ? { color: t.sidebarText, backgroundColor: t.bgSidebarActive }
                : hasActiveDescendant && isServiceSubgroup
                  ? { color: t.sidebarText }
                  : isServiceSubgroup
                    ? { color: t.sidebarMuted }
                    : undefined
            }
          >
            {!isServiceSubgroup && (
              <div
                className={`erp-sidebar-nav-icon relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                  showFullHighlight ? '' : 'group-hover:bg-[color:var(--sb-hover-icon)]'
                }`}
                style={{ backgroundColor: showFullHighlight ? `${t.accent}20` : undefined }}
              >
                <Icon size={16} strokeWidth={showFullHighlight ? 2.2 : 1.75} />
                {collapsed ? <NavCountBadge count={item.badge} collapsed /> : null}
              </div>
            )}
            {!collapsed && (
              <>
                <span className={`flex-1 truncate ${isServiceSubgroup ? 'font-semibold uppercase tracking-wide' : ''}`}>
                  {item.label}
                </span>
                <NavCountBadge count={item.badge} />
                <ChevronDown
                  size={14}
                  className={`shrink-0 transition-transform duration-200 ${groupOpen ? 'rotate-180' : ''}`}
                />
              </>
            )}
          </button>
          {!collapsed && groupOpen && (
            <div className={`mt-0.5 space-y-0.5 ${isServiceSubgroup ? '' : ''}`}>
              {item.children.map((child) => renderNavEntry(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    return renderNavButton(item, { depth });
  };

  const lightSidebar = String(t.bgSidebar ?? '').trim().toLowerCase().startsWith('#f');
  const sidebarBackground = lightSidebar
    ? [
        `linear-gradient(180deg, color-mix(in srgb, ${t.bgSidebar} 72%, ${t.bgCard} 28%) 0%, ${t.bgSidebar} 58%, color-mix(in srgb, ${t.bgSidebar} 94%, ${t.text} 6%) 100%)`,
      ].join(', ')
    : [
        `radial-gradient(ellipse 120% 60% at 0% -8%, color-mix(in srgb, ${t.accent} 10%, transparent), transparent 58%)`,
        `linear-gradient(180deg, color-mix(in srgb, ${t.bgSidebar} 94%, ${t.accent} 6%) 0%, ${t.bgSidebar} 48%, color-mix(in srgb, ${t.bgSidebar} 96%, #000 4%) 100%)`,
      ].join(', ');
  const sidebarHover = lightSidebar
    ? `color-mix(in srgb, ${t.accent} 5%, rgba(15, 23, 42, 0.028))`
    : `color-mix(in srgb, ${t.accent} 11%, transparent)`;
  const sidebarHoverIcon = lightSidebar
    ? `color-mix(in srgb, ${t.accent} 8%, rgba(15, 23, 42, 0.035))`
    : `color-mix(in srgb, ${t.accent} 17%, transparent)`;
  const sidebarBorder = lightSidebar ? t.border : t.glassBorder;
  const sidebarShadow = lightSidebar
    ? `12px 0 30px color-mix(in srgb, ${t.cardShadow} 92%, transparent)`
    : `10px 0 34px color-mix(in srgb, ${t.cardShadow} 86%, transparent)`;
  const brandBackground = `linear-gradient(135deg, ${t.avatarGradientA}, ${t.avatarGradientB})`;
  const brandShadow = lightSidebar
    ? `0 10px 22px color-mix(in srgb, ${t.glow} 72%, transparent)`
    : `0 4px 12px ${t.glow}`;

  return (
    <aside
      className="erp-sidebar relative z-20 flex h-full shrink-0 flex-col overflow-hidden transform-gpu antialiased"
      onPointerEnter={isDrawer ? undefined : handlePointerEnter}
      onPointerLeave={isDrawer ? undefined : handlePointerLeave}
      style={{
        width: collapsed ? '72px' : '240px',
        minWidth: collapsed ? '72px' : '240px',
        transition:
          'width 480ms cubic-bezier(0.22, 1, 0.36, 1), min-width 480ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 480ms cubic-bezier(0.22, 1, 0.36, 1)',
        background: sidebarBackground,
        borderRight: `1px solid ${sidebarBorder}`,
        boxShadow: sidebarShadow,
        '--sb-text': t.sidebarText,
        '--sb-muted': t.sidebarMuted,
        '--sb-hover': sidebarHover,
        '--sb-hover-icon': sidebarHoverIcon,
        '--sb-active': t.bgSidebarActive,
        '--sb-accent': t.accent,
      }}
    >
      {/* Brand */}
      <div className={`px-4 py-6 ${collapsed ? 'flex justify-center' : 'flex items-center justify-between'}`}>
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}>
          <div
            className="erp-sidebar-brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
            style={{
              background: brandBackground,
              color: '#fff',
              boxShadow: brandShadow,
            }}
          >
            HB
          </div>
          <div
            className={`min-w-0 overflow-hidden transition-[opacity,max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed ? 'pointer-events-none max-w-0 opacity-0' : 'max-w-[200px] opacity-100'
            }`}
            style={{ transitionDelay: collapsed ? '0ms' : '40ms' }}
          >
            <div className="text-[14px] font-bold tracking-tight whitespace-nowrap" style={{ color: t.sidebarText }}>
              HB Group
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap" style={{ color: t.sidebarMuted }}>
              Enterprise
            </div>
          </div>
        </div>
        {!collapsed && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('closeMobileSidebar'))}
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-200 hover:bg-[color:var(--sb-hover)] hover:text-[color:var(--sb-text)] lg:hidden"
            style={{ color: t.sidebarMuted }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Nav */}
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
        {!collapsed && (
          <div className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.15em]" style={{ color: t.sidebarMuted }}>
            Menu
          </div>
        )}
        <nav className="space-y-0.5">{navItems.map((item) => renderNavEntry(item, 0))}</nav>
      </div>

      {/* Desktop: pin — same visual language as collapsed nav rows (no heavy frame) */}
      {!isDrawer && (
        <div className="erp-sidebar-pin mt-auto shrink-0 px-2 pb-2 pt-0">
          <button
            type="button"
            onClick={togglePinSidebar}
            aria-pressed={lockedOpen}
            aria-label={lockedOpen ? 'Unpin sidebar' : 'Pin sidebar open'}
            title={lockedOpen ? 'Unpin — sidebar follows hover' : 'Pin — keep sidebar open'}
            className={`erp-sidebar-nav-row erp-sidebar-pin-row ${lockedOpen ? 'is-active' : ''} group flex w-full items-center rounded-xl text-left text-[13px] font-medium transition-all duration-200 ${
              collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-3 py-2'
            } ${
              lockedOpen
                ? 'shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_22%,transparent)] hover:brightness-[1.04]'
                : 'text-[color:var(--sb-muted)] hover:bg-[color:var(--sb-hover)] hover:text-[color:var(--sb-text)] hover:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_12%,transparent)]'
            }`}
            style={
              lockedOpen
                ? {
                    color: t.sidebarText,
                    backgroundColor: t.bgSidebarActive,
                  }
                : undefined
            }
          >
            <div
              className={`erp-sidebar-nav-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                lockedOpen ? '' : 'group-hover:bg-[color:var(--sb-hover-icon)]'
              }`}
              style={{ backgroundColor: lockedOpen ? `${t.accent}20` : undefined }}
            >
              {lockedOpen ? (
                <ChevronLeft size={16} strokeWidth={2.2} />
              ) : (
                <ChevronRight size={16} strokeWidth={1.75} />
              )}
            </div>
            {!collapsed && (
              <span className="min-w-0 flex-1 truncate text-inherit">
                {lockedOpen ? 'Pinned open' : 'Pin sidebar'}
              </span>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
