import {
  CalendarClock,
  Car,
  ClipboardCheck,
  ClipboardList,
  Contact,
  ExternalLink,
  Globe,
  IdCard,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { BrandEmblem } from '../../components/navigation/BrandEmblem.jsx';
import { LanguageSwitcher } from '../../components/navigation/LanguageSwitcher.jsx';
import { ThemeToggle } from '../../components/navigation/ThemeToggle.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickPersonDisplayName } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { useUiStore } from '../../stores/ui.store.js';

export function AdminLayout() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const clearSession = useAuthStore((s) => s.clearSession);

  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const navItems = [
    {
      to: '/admin',
      end: true,
      label: t('admin:sidebar.dashboard'),
      Icon: LayoutDashboard,
      show: true,
    },
    {
      to: '/admin/applications',
      label: t('admin:sidebar.applications'),
      Icon: ClipboardList,
      show: hasAnyPermission([PERMISSIONS.APPLICATIONS_VIEW, PERMISSIONS.APPLICATIONS_CREATE]),
    },
    {
      to: '/admin/test-slots',
      label: t('admin:sidebar.slots'),
      Icon: CalendarClock,
      show: hasAnyPermission([PERMISSIONS.SLOTS_MANAGE, PERMISSIONS.APPOINTMENTS_MANAGE]),
    },
    {
      to: '/admin/examiner-queue',
      label: t('admin:sidebar.examiner'),
      Icon: ClipboardCheck,
      show: hasAnyPermission([PERMISSIONS.TESTS_RECORD, PERMISSIONS.APPOINTMENTS_VIEW]),
    },
    {
      to: '/admin/licenses',
      label: t('admin:sidebar.licenses'),
      Icon: IdCard,
      show: hasAnyPermission([PERMISSIONS.LICENSES_VIEW]),
    },
    {
      to: '/admin/international-licenses',
      label: t('admin:sidebar.internationalLicenses'),
      Icon: Globe,
      show: hasAnyPermission([PERMISSIONS.INTERNATIONAL_LICENSES_VIEW]),
    },
    {
      to: '/admin/detentions',
      label: t('admin:sidebar.detentions'),
      Icon: Lock,
      show: hasAnyPermission([PERMISSIONS.DETENTIONS_VIEW, PERMISSIONS.DETENTIONS_CREATE]),
    },
    {
      to: '/admin/drivers',
      label: t('admin:sidebar.drivers'),
      Icon: Car,
      show: hasAnyPermission([PERMISSIONS.DRIVERS_VIEW]),
    },
    {
      to: '/admin/news',
      label: t('admin:sidebar.news'),
      Icon: Newspaper,
      show: hasAnyPermission([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_PUBLISH]),
    },
    {
      to: '/admin/people',
      label: t('admin:sidebar.people'),
      Icon: Contact,
      show: hasAnyPermission([PERMISSIONS.PEOPLE_VIEW, PERMISSIONS.PEOPLE_CREATE]),
    },
    {
      to: '/admin/users',
      label: t('admin:sidebar.users'),
      Icon: Users,
      show: hasAnyPermission([PERMISSIONS.USERS_VIEW, PERMISSIONS.USERS_MANAGE]),
    },
    {
      to: '/admin/roles',
      label: t('admin:sidebar.roles'),
      Icon: Shield,
      show: hasAnyPermission([PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_VIEW]),
    },
    {
      to: '/admin/configuration',
      label: t('admin:sidebar.configuration'),
      Icon: Settings,
      show: hasAnyPermission([
        PERMISSIONS.APPLICATION_TYPES_UPDATE,
        PERMISSIONS.LICENSE_CLASSES_UPDATE,
        PERMISSIONS.TEST_TYPES_UPDATE,
        PERMISSIONS.SETTINGS_MANAGE,
      ]),
    },
    {
      to: '/admin/audit-logs',
      label: t('admin:sidebar.auditLogs'),
      Icon: ScrollText,
      show: hasAnyPermission([PERMISSIONS.AUDIT_VIEW]),
    },
  ].filter((item) => item.show);

  const handleLogout = async () => {
    await apiRequest(`${API_ENDPOINTS.AUTH_LOGOUT}?audience=staff`, {
      method: 'POST',
    }).catch(() => {});
    clearSession();
    navigate('/admin/login');
  };

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const trimmed = quickQuery.trim();
    if (!trimmed) return;
    if (/^\d{14}$/.test(trimmed) && hasAnyPermission([PERMISSIONS.PEOPLE_VIEW])) {
      navigate('/admin/people');
    } else {
      navigate('/admin/applications');
    }
    setQuickQuery('');
  };

  const renderLinks = (onItemClick, forceExpanded = false) => {
    const isCollapsed = sidebarCollapsed && !forceExpanded;
    return (
      <nav className="space-y-1 px-3 py-4">
        {navItems.map((item) => {
          const NavIcon = item.Icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onItemClick}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-brand text-white shadow-md shadow-brand/25'
                    : 'text-fg-secondary hover:bg-surface-subtle hover:text-fg dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white'
                }`
              }
            >
              <NavIcon className="h-4 w-4 shrink-0" />
              {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
            </NavLink>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="flex min-h-screen bg-canvas text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-fg"
      >
        {t('nav.skipToMain')}
      </a>

      {/* Desktop Persistent Sidebar */}
      <aside
        className={`no-print sticky top-0 hidden h-screen shrink-0 border-e border-border-subtle bg-surface text-fg transition-all duration-150 dark:border-white/10 dark:bg-[#071224] dark:text-white lg:flex lg:flex-col ${
          sidebarCollapsed ? 'w-[78px]' : 'w-[268px]'
        }`}
      >
        <div
          className={`flex h-16 items-center justify-between gap-2 border-b border-border-subtle dark:border-white/10 ${
            sidebarCollapsed ? 'px-2.5' : 'px-4'
          }`}
        >
          <BrandEmblem to="/admin" compact={sidebarCollapsed} className="min-w-0 flex-1" />
          <button
            type="button"
            onClick={toggleSidebar}
            className="shrink-0 cursor-pointer rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4 rtl:-scale-x-100" />
            ) : (
              <PanelLeftClose className="h-4 w-4 rtl:-scale-x-100" />
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">{renderLinks(undefined, false)}</div>

        {!sidebarCollapsed ? (
          <div className="border-t border-border-subtle p-3.5 dark:border-white/10">
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 dark:border-white/10 dark:bg-white/5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-xs font-extrabold text-white">
                  {user?.username?.slice(0, 2)?.toUpperCase() || 'ST'}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-fg dark:text-white">
                    {pickPersonDisplayName(user?.person, language) || user?.username}
                  </p>
                  <p
                    dir="ltr"
                    className="truncate text-start font-mono-code text-[11px] font-medium text-brand dark:text-amber-300"
                  >
                    @{user?.username}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-surface text-fg shadow-2xl dark:bg-[#071224] dark:text-white">
            <div className="flex h-16 items-center justify-between gap-2 border-b border-border-subtle px-4 dark:border-white/10">
              <BrandEmblem to="/admin" className="min-w-0 flex-1" />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="shrink-0 rounded-lg p-1.5 text-fg-muted hover:bg-surface-subtle hover:text-fg dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label={t('actions.close')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderLinks(() => setMobileNavOpen(false), true)}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border-subtle bg-surface/95 px-4 shadow-2xs backdrop-blur-md sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-strong bg-surface text-fg-secondary hover:text-fg lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Quick Command Search */}
            <form
              onSubmit={handleQuickSearch}
              className="hidden max-w-xs flex-1 items-center gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 md:flex"
            >
              <Search className="h-4 w-4 shrink-0 text-fg-muted" />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder={t('actions.search')}
                className="w-full bg-transparent text-xs text-fg placeholder:text-fg-muted focus:outline-none"
              />
            </form>

            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-fg-secondary transition-colors hover:border-brand/40 hover:text-brand xl:inline-flex"
            >
              <span>{t('nav.home')}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-fg-secondary sm:inline-flex">
              <CalendarClock className="h-3.5 w-3.5 text-brand" />
              <span>{formatCairoDate(new Date().toISOString(), language)}</span>
            </span>

            <LanguageSwitcher />
            <ThemeToggle />

            <div className="hidden items-center gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-fg lg:flex">
              <Shield className="h-3.5 w-3.5 text-brand" />
              <span className="max-w-[180px] truncate">
                {pickPersonDisplayName(user?.person, language) || user?.username}
              </span>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              aria-label={t('nav.logout')}
              title={t('nav.logout')}
            >
              <LogOut className="h-4 w-4 rtl:-scale-x-100" />
              <span className="hidden sm:inline">{t('nav.logout')}</span>
            </Button>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>

        <footer className="no-print border-t border-border-subtle bg-surface px-4 py-3.5 text-xs text-fg-muted sm:px-6">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-2 sm:flex-row">
            <span>{t('footer.rights')}</span>
            <span>{t('footer.currencyNote')}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
