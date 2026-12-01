import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  Mail,
  MapPin,
  Menu,
  PhoneCall,
  Send,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { BrandEmblem } from '../../components/navigation/BrandEmblem.jsx';
import { LanguageSwitcher } from '../../components/navigation/LanguageSwitcher.jsx';
import { ThemeToggle } from '../../components/navigation/ThemeToggle.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function PublicLayout() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);

  const navLinkClass = ({ isActive }) =>
    `relative py-1 text-sm font-semibold transition-colors ${
      isActive
        ? 'text-brand after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-brand'
        : 'text-fg-secondary hover:text-fg'
    }`;

  const anchorLinkClass = 'py-1 text-sm font-semibold text-fg-secondary transition-colors hover:text-brand';

  const handleSubscribe = () => {
    if (!newsletterEmail.trim()) return;
    setNewsletterSubscribed(true);
    setNewsletterEmail('');
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-fg"
      >
        {t('nav.skipToMain')}
      </a>

      {/* Top Civic Utility Strip */}
      <div className="no-print hidden border-b border-border-subtle bg-surface-subtle text-xs text-fg-secondary dark:border-white/10 dark:bg-[#071224] dark:text-slate-300 lg:block">
        <div className="mx-auto flex h-10 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-5">
            <span className="inline-flex items-center gap-1.5">
              <PhoneCall className="h-3.5 w-3.5 text-brand dark:text-rose-400" />
              <span dir="ltr">16998 · +20 2 2400 0000</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-brand dark:text-rose-400" />
              <span dir="ltr">support@dvld.gov.eg</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>{t('footer.workingHoursValue')}</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-fg-secondary dark:text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t('footer.headquartersValue')}</span>
            </span>
            <span className="h-3.5 w-px bg-border-strong dark:bg-white/15" aria-hidden="true" />
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 font-semibold text-brand transition-colors hover:text-brand-hover dark:text-amber-300 dark:hover:text-white"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>{t('nav.staffLogin')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Sticky Navigation Header */}
      <header className="no-print sticky top-0 z-30 border-b border-border-subtle bg-surface/95 shadow-2xs backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <BrandEmblem to="/" />

          <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
            <NavLink to="/" end className={navLinkClass}>
              {t('nav.home')}
            </NavLink>
            <a href="/#services" className={anchorLinkClass}>
              {t('nav.services')}
            </a>
            <a href="/#classes" className={anchorLinkClass}>
              {t('nav.licenseClasses')}
            </a>
            <a href="/#steps" className={anchorLinkClass}>
              {t('nav.howItWorks')}
            </a>
            <a href="/#calculator" className={anchorLinkClass}>
              {t('nav.feeCalculator')}
            </a>
            <NavLink to="/news" className={navLinkClass}>
              {t('nav.news')}
            </NavLink>
          </nav>

          {/* Single unified action bar so LanguageSwitcher & ThemeToggle exist once in DOM */}
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />

            {user ? (
              <Link
                to={user.accountType === ACCOUNT_TYPES.STAFF ? '/admin' : '/portal'}
                className="hidden sm:inline-flex"
              >
                <Button size="sm">
                  {user.accountType === ACCOUNT_TYPES.STAFF
                    ? t('nav.adminPanel')
                    : t('nav.portal')}
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="hidden md:inline-flex">
                  <Button variant="ghost" size="sm">
                    {t('nav.login')}
                  </Button>
                </Link>
                <Link to="/register" className="hidden sm:inline-flex">
                  <Button size="sm">
                    <span>{t('nav.applyNow')}</span>
                    <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                  </Button>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-strong bg-surface text-fg-secondary transition-colors hover:text-fg lg:hidden"
              aria-label="Menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-Down Drawer */}
        {mobileOpen ? (
          <div className="border-t border-border-subtle bg-surface px-4 py-5 shadow-lg lg:hidden">
            <div className="flex flex-col gap-3">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-fg hover:bg-surface-subtle"
              >
                {t('nav.home')}
              </Link>
              <a
                href="/#services"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-fg-secondary hover:bg-surface-subtle hover:text-fg"
              >
                {t('nav.services')}
              </a>
              <a
                href="/#classes"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-fg-secondary hover:bg-surface-subtle hover:text-fg"
              >
                {t('nav.licenseClasses')}
              </a>
              <a
                href="/#steps"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-fg-secondary hover:bg-surface-subtle hover:text-fg"
              >
                {t('nav.howItWorks')}
              </a>
              <a
                href="/#calculator"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-fg-secondary hover:bg-surface-subtle hover:text-fg"
              >
                {t('nav.feeCalculator')}
              </a>
              <Link
                to="/news"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-fg-secondary hover:bg-surface-subtle hover:text-fg"
              >
                {t('nav.news')}
              </Link>

              <div className="mt-2 grid gap-2 border-t border-border-subtle pt-3 sm:grid-cols-2">
                {user ? (
                  <Link
                    to={user.accountType === ACCOUNT_TYPES.STAFF ? '/admin' : '/portal'}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Button className="w-full" size="sm">
                      {user.accountType === ACCOUNT_TYPES.STAFF
                        ? t('nav.adminPanel')
                        : t('nav.portal')}
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMobileOpen(false)}>
                      <Button variant="secondary" className="w-full" size="sm">
                        {t('nav.login')}
                      </Button>
                    </Link>
                    <Link to="/register" onClick={() => setMobileOpen(false)}>
                      <Button className="w-full" size="sm">
                        {t('nav.register')}
                      </Button>
                    </Link>
                  </>
                )}
              </div>

              <Link
                to="/admin/login"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 px-2 pt-1 text-xs font-semibold text-fg-muted hover:text-brand"
              >
                <Shield className="h-3.5 w-3.5" />
                {t('nav.staffLogin')}
              </Link>
            </div>
          </div>
        ) : null}
      </header>

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      {/* Pre-Footer Civic Call-to-Action Banner */}
      <section className="no-print relative overflow-hidden bg-gradient-to-r from-[#b91c1c] via-[#9f1239] to-[#081529] py-12 text-white">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute end-0 top-0 h-full w-1/2 opacity-12 rtl:-scale-x-100"
          viewBox="0 0 500 200"
          fill="none"
        >
          <path d="M50 200 L220 0 L280 0 L150 200 Z" fill="currentColor" />
          <path d="M230 200 L380 0 L420 0 L310 200 Z" fill="currentColor" />
        </svg>

        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-amber-200 backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5" />
              {t('footer.ctaEyebrow')}
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {t('footer.ctaTitle')}
            </h2>
            <p className="text-sm text-rose-100/90 sm:text-base">{t('footer.ctaSubtitle')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={
                user
                  ? user.accountType === ACCOUNT_TYPES.STAFF
                    ? '/admin'
                    : '/portal/services'
                  : '/register'
              }
            >
              <button
                type="button"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-[#9f1239] shadow-md transition-transform hover:bg-slate-100 active:scale-[0.99]"
              >
                <span>{t('footer.ctaPrimary')}</span>
                <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
              </button>
            </Link>
            <Link to="/news">
              <button
                type="button"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20"
              >
                <span>{t('footer.ctaSecondary')}</span>
              </button>
            </Link>
          </div>
        </div>
      </section>

      {/* Complete 4-Column Civic Footer */}
      <footer className="no-print border-t border-border-subtle bg-surface-subtle text-fg-secondary dark:border-white/10 dark:bg-[#071224] dark:text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Column 1: Brand & Official Identity */}
            <div className="space-y-4 lg:col-span-4">
              <BrandEmblem to="/" />
              <p className="max-w-sm text-sm leading-relaxed text-fg-muted dark:text-slate-400">
                {t('footer.aboutDesc')}
              </p>
              <div className="flex items-center gap-2.5 pt-1">
                {[
                  { label: 'Portal', Icon: Globe, to: '/' },
                  { label: 'Hotline', Icon: PhoneCall, to: '/login' },
                  { label: 'Support', Icon: Mail, to: '/news' },
                  { label: 'Security', Icon: Shield, to: '/admin/login' },
                ].map((item) => {
                  const SocialIcon = item.Icon;
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      aria-label={item.label}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-border-subtle bg-surface text-fg-secondary transition-colors hover:border-brand hover:bg-brand hover:text-white dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                    >
                      <SocialIcon className="h-4 w-4" />
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Column 2: Quick Navigation */}
            <div className="space-y-3.5 lg:col-span-2">
              <h3 className="text-sm font-bold tracking-wide text-fg dark:text-white">
                {t('footer.quickLinksTitle')}
              </h3>
              <ul className="space-y-2.5 text-sm text-fg-secondary dark:text-slate-400">
                <li>
                  <Link to="/" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('nav.home')}
                  </Link>
                </li>
                <li>
                  <a href="/#services" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('nav.services')}
                  </a>
                </li>
                <li>
                  <a href="/#classes" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('nav.licenseClasses')}
                  </a>
                </li>
                <li>
                  <a href="/#calculator" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('nav.feeCalculator')}
                  </a>
                </li>
                <li>
                  <Link to="/news" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('nav.news')}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/login"
                    className="transition-colors hover:text-brand dark:hover:text-amber-300"
                  >
                    {t('nav.staffLogin')}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 3: Core Licensing Services */}
            <div className="space-y-3.5 lg:col-span-3">
              <h3 className="text-sm font-bold tracking-wide text-fg dark:text-white">
                {t('footer.servicesTitle')}
              </h3>
              <ul className="space-y-2.5 text-sm text-fg-secondary dark:text-slate-400">
                <li>
                  <Link to="/register" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('footer.serviceLinks.newLicense')}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('footer.serviceLinks.renewLicense')}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('footer.serviceLinks.replaceLostDamaged')}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('footer.serviceLinks.releaseDetained')}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('footer.serviceLinks.internationalLicense')}
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-brand dark:hover:text-white">
                    {t('footer.serviceLinks.bookExam')}
                  </Link>
                </li>
              </ul>
            </div>

            {/* Column 4: Contact & Bulletin Updates */}
            <div className="space-y-4 lg:col-span-3">
              <h3 className="text-sm font-bold tracking-wide text-fg dark:text-white">
                {t('footer.contactTitle')}
              </h3>
              <ul className="space-y-2.5 text-xs text-fg-secondary dark:text-slate-400">
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand dark:text-rose-400" />
                  <span>{t('footer.headquartersValue')}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <PhoneCall className="h-4 w-4 shrink-0 text-brand dark:text-rose-400" />
                  <span dir="ltr">16998 · +20 2 2400 0000</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-brand dark:text-rose-400" />
                  <span dir="ltr">support@dvld.gov.eg</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{t('footer.workingHoursValue')}</span>
                </li>
              </ul>

              <div className="rounded-xl border border-border-subtle bg-surface p-3.5 dark:border-white/10 dark:bg-white/5">
                <p className="mb-2 text-xs font-semibold text-fg dark:text-white">
                  {t('footer.newsletterTitle')}
                </p>
                {newsletterSubscribed ? (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-status-success-fg dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{t('footer.newsletterSuccess')}</span>
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSubscribe();
                        }
                      }}
                      placeholder={t('footer.newsletterPlaceholder')}
                      dir="ltr"
                      className="min-w-0 flex-1 rounded-lg border border-border-strong bg-surface-subtle px-3 py-2 text-start text-xs text-fg placeholder:text-fg-muted focus:border-brand focus:outline-none dark:border-white/15 dark:bg-[#0b1b34] dark:text-white dark:placeholder:text-slate-400 dark:focus:border-rose-400"
                    />
                    <button
                      type="button"
                      onClick={handleSubscribe}
                      aria-label={t('footer.newsletterBtn')}
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-brand px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-hover"
                    >
                      <Send className="h-3.5 w-3.5 rtl:-scale-x-100" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Legal & Standards Bar */}
          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border-subtle pt-6 text-center text-xs text-fg-muted dark:border-white/10 dark:text-slate-400 sm:flex-row sm:text-start">
            <p>{t('footer.rights')}</p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <span>{t('footer.currencyNote')}</span>
              <span
                className="hidden h-3 w-px bg-border-strong dark:bg-white/15 sm:inline-block"
                aria-hidden="true"
              />
              <Link to="/news" className="hover:text-brand dark:hover:text-white">
                {t('footer.privacyPolicy')}
              </Link>
              <Link to="/news" className="hover:text-brand dark:hover:text-white">
                {t('footer.termsOfService')}
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
