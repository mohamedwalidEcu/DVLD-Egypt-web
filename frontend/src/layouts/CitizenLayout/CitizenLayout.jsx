import {
  Bell,
  CalendarClock,
  CreditCard,
  ExternalLink,
  FileCheck2,
  Grid,
  Headphones,
  Home,
  IdCard,
  LogOut,
  Menu,
  User,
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
import { NotificationBell } from '../../features/notifications/NotificationBell.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { pickPersonDisplayName } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function CitizenLayout() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navLinks = [
    { to: '/portal', end: true, label: t('nav.portal'), Icon: Home },
    { to: '/portal/services', label: t('nav.services'), Icon: Grid },
    { to: '/portal/applications', label: t('nav.myApps'), Icon: FileCheck2 },
    { to: '/portal/licenses', label: t('nav.licenses'), Icon: IdCard },
    { to: '/portal/appointments', label: t('nav.appointments'), Icon: CalendarClock },
    { to: '/portal/payments', label: t('nav.payments'), Icon: CreditCard },
    { to: '/portal/notifications', label: t('portal:notifications.bellLabel'), Icon: Bell },
    { to: '/portal/profile', label: t('nav.profile'), Icon: User },
  ];

  const handleLogout = async () => {
    await apiRequest(`${API_ENDPOINTS.AUTH_LOGOUT}?audience=citizen`, {
      method: 'POST',
    }).catch(() => {});
    clearSession();
    navigate('/login');
  };

  const displayName = pickPersonDisplayName(user?.person, language);

  const renderSidebarContent = (onNavigate = null) => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <BrandEmblem to="/portal" className="min-w-0 flex-1" />
          {onNavigate ? (
            <button
              type="button"
              onClick={onNavigate}
              className="shrink-0 rounded-lg p-1.5 text-fg-muted hover:bg-surface-subtle hover:text-fg dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white lg:hidden"
              aria-label={t('actions.close')}
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        {/* Citizen Identity Summary Chip */}
        <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-3.5 dark:border-white/10 dark:bg-white/6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-sm font-extrabold text-white shadow-sm">
              {displayName?.slice(0, 1)?.toUpperCase() || 'C'}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-fg dark:text-white">
                {displayName || t('nav.portal')}
              </p>
              <p
                dir="ltr"
                className="truncate text-start font-mono-code text-[11px] text-fg-muted dark:text-slate-300"
              >
                {user?.person?.nationalId || ''}
              </p>
            </div>
          </div>
        </div>

        {/* Sidebar Navigation Links */}
        <nav aria-label="Citizen Navigation" className="space-y-1">
          {navLinks.map((item) => {
            const NavIcon = item.Icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate || undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-brand text-white shadow-md shadow-brand/25'
                      : 'text-fg-secondary hover:bg-surface-subtle hover:text-fg dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white'
                  }`
                }
              >
                <NavIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Support Card */}
      <div className="mt-6 space-y-3 border-t border-border-subtle pt-4 dark:border-white/10">
        <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-3.5 text-xs text-fg-secondary dark:border-white/10 dark:bg-gradient-to-br dark:from-[#102444] dark:to-[#0a1830] dark:text-slate-300">
          <div className="flex items-center gap-2 font-bold text-fg dark:text-white">
            <Headphones className="h-4 w-4 text-brand dark:text-rose-400" />
            <span>{t('public:faq.helpTitle')}</span>
          </div>
          <p className="mt-1 leading-relaxed text-fg-muted dark:text-slate-300/90">
            <span dir="ltr">16998</span> · <span dir="ltr">support@dvld.gov.eg</span>
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-fg"
      >
        {t('nav.skipToMain')}
      </a>

      {/* Persistent Desktop Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-68 shrink-0 border-e border-border-subtle bg-surface text-fg dark:border-white/10 dark:bg-[#071224] dark:text-white lg:block">
        {renderSidebarContent(null)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {drawerOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] bg-surface text-fg shadow-2xl dark:bg-[#071224] dark:text-white">
            {renderSidebarContent(() => setDrawerOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main Portal Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-border-subtle bg-surface/95 shadow-2xs backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-strong bg-surface text-fg-secondary hover:text-fg lg:hidden"
                aria-label="Menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="lg:hidden">
                <BrandEmblem to="/portal" compact />
              </div>

              <Link
                to="/"
                className="hidden items-center gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-fg-secondary transition-colors hover:border-brand/40 hover:text-brand sm:inline-flex"
              >
                <span>{t('nav.home')}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex items-center gap-2">
              <NotificationBell />
              <LanguageSwitcher />
              <ThemeToggle />

              <div className="hidden items-center gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-fg md:flex">
                <User className="h-3.5 w-3.5 text-brand" />
                <span className="max-w-[160px] truncate">{displayName}</span>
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
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:px-8"
        >
          <Outlet />
        </main>

        {/* Compact Portal Workspace Footer */}
        <footer className="no-print border-t border-border-subtle bg-surface px-4 py-4 text-xs text-fg-muted sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 sm:flex-row">
            <span>{t('footer.rights')}</span>
            <span dir="ltr">16998 · support@dvld.gov.eg</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
