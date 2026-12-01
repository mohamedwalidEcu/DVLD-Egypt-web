import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  FileWarning,
  Globe,
  HelpCircle,
  IdCard,
  Minus,
  Newspaper,
  PhoneCall,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { VehicleIllustration } from '../../components/data-display/VehicleIllustration.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { HeroShowcaseCard } from './HeroShowcaseCard.jsx';
import { ServiceFeeSimulator } from './ServiceFeeSimulator.jsx';

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(
  /\/api\/v1\/?$/,
  ''
);

const SERVICE_META = {
  NEW_LOCAL_LICENSE: {
    Icon: IdCard,
    category: 'issuance',
    iconBg: 'bg-rose-500/12 text-brand',
  },
  RETAKE_TEST: {
    Icon: RotateCcw,
    category: 'issuance',
    iconBg: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  RENEW_LICENSE: {
    Icon: RefreshCw,
    category: 'maintenance',
    iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  },
  REPLACE_LOST_LICENSE: {
    Icon: FileWarning,
    category: 'maintenance',
    iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  REPLACE_DAMAGED_LICENSE: {
    Icon: ClipboardCheck,
    category: 'maintenance',
    iconBg: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
  },
  RELEASE_DETAINED_LICENSE: {
    Icon: ShieldAlert,
    category: 'special',
    iconBg: 'bg-rose-500/12 text-brand',
  },
  NEW_INTERNATIONAL_LICENSE: {
    Icon: Globe,
    category: 'special',
    iconBg: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
  },
};

const STEP_ICONS = [UserCheck, CreditCard, CalendarCheck, Award];
const PILLAR_ICONS = [ShieldCheck, Building2, Clock, Sparkles];

export function HomePage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const user = useAuthStore((s) => s.user);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [serviceTab, setServiceTab] = useState('all');

  const howItWorksSteps = t('public:howItWorks.steps', { returnObjects: true }) || [];
  const faqItems = t('public:faq.items', { returnObjects: true }) || [];
  const whyPillars = t('public:whyChoose.items', { returnObjects: true }) || [];
  const testimonials = t('public:testimonials.items', { returnObjects: true }) || [];

  const servicesQuery = useQuery({
    queryKey: ['public', 'services'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_SERVICES),
  });

  const classesQuery = useQuery({
    queryKey: ['public', 'license-classes'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_LICENSE_CLASSES),
  });

  const testTypesQuery = useQuery({
    queryKey: ['public', 'test-types'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_TEST_TYPES),
  });

  const newsQuery = useQuery({
    queryKey: ['public', 'news', 'home'],
    queryFn: () => apiRequest(`${API_ENDPOINTS.PUBLIC_NEWS}?limit=3`),
  });

  const liveServices = servicesQuery.data?.data || [];
  const liveClasses = classesQuery.data?.data || [];
  const liveTestTypes = testTypesQuery.data?.data || [];
  const latestNews = newsQuery.data?.data || [];

  const filteredServices =
    serviceTab === 'all'
      ? liveServices
      : liveServices.filter((s) => SERVICE_META[s.code]?.category === serviceTab);

  const getServiceApplyLink = (code) => {
    if (user?.accountType === ACCOUNT_TYPES.CITIZEN) {
      return `/portal/apply/${code}`;
    }
    return '/register';
  };

  return (
    <div>
      {/* 1. Full-Bleed Photographic Hero Banner + 4-Stat Trust Bar */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-50 via-white to-rose-50/40 text-fg dark:bg-[#071326] dark:from-[#071326] dark:via-[#071326] dark:to-[#071326] dark:text-white">
        <img
          src="/images/hero-boulevard.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-10 dark:opacity-32"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/95 via-white/88 to-slate-50/60 rtl:bg-gradient-to-l dark:from-[#061021]/95 dark:via-[#091931]/88 dark:to-[#0b1f3b]/68"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -start-24 top-12 h-80 w-80 rounded-full bg-brand/12 blur-3xl dark:bg-brand-crimson/20"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-22 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface px-4 py-1.5 text-xs font-semibold text-brand shadow-2xs backdrop-blur-xs dark:border-white/15 dark:bg-white/10 dark:text-amber-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {t('public:hero.badge')}
            </span>

            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-fg dark:text-white sm:text-5xl lg:leading-[1.15]">
              <span>{t('public:hero.title')}</span>{' '}
              <span className="text-brand dark:text-rose-400">{t('public:hero.titleAccent')}</span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-fg-secondary dark:text-slate-200/90 sm:text-lg">
              {t('public:hero.subtitle')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to={user ? '/portal/services' : '/register'}>
                <Button size="lg">
                  <span>{t('public:hero.ctaPrimary')}</span>
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                </Button>
              </Link>
              <Link to={user ? '/portal' : '/login'}>
                <button
                  type="button"
                  className="inline-flex h-11 sm:h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-6 text-sm sm:text-base font-semibold text-fg shadow-2xs backdrop-blur-xs transition-colors hover:bg-surface-subtle dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                >
                  {t('public:hero.ctaSecondary')}
                </button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <HeroShowcaseCard />
          </div>
        </div>

        {/* 4-KPI Civic Trust Strip */}
        <div className="relative border-t border-border-subtle bg-surface/92 backdrop-blur-md dark:border-white/10 dark:bg-[#050e1d]/90">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-6 sm:px-6 md:grid-cols-4 lg:px-8">
            {[
              { value: '7', suffix: '+', label: t('public:hero.stats.services') },
              { value: '7', suffix: '', label: t('public:hero.stats.classes') },
              { value: 'EGP', suffix: '', label: t('public:hero.stats.currency') },
              { value: '24/7', suffix: '', label: t('public:hero.stats.availability') },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                className={`flex items-center gap-3.5 ${
                  idx > 0 ? 'md:border-s md:border-border-subtle md:ps-6 dark:md:border-white/10' : ''
                }`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-status-danger-bg font-mono-code text-sm font-extrabold text-brand dark:bg-rose-500/15 dark:text-rose-400">
                  0{idx + 1}
                </span>
                <div>
                  <p
                    dir="ltr"
                    className="text-start text-xl font-black text-fg dark:text-white sm:text-2xl"
                  >
                    {stat.value}
                    <span className="text-brand dark:text-rose-400">{stat.suffix}</span>
                  </p>
                  <p className="text-xs font-medium text-fg-secondary dark:text-slate-300">
                    {stat.label}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Seven Core Services Grid */}
      <section id="services" className="scroll-mt-20 bg-canvas py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-danger-bg px-3.5 py-1 text-xs font-bold text-brand">
                <Sparkles className="h-3.5 w-3.5" />
                {t('nav.services')}
              </span>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                {t('public:servicesSection.title')}
              </h2>
              <p className="mt-1.5 text-sm text-fg-secondary sm:text-base">
                {t('public:servicesSection.subtitle')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {['all', 'issuance', 'maintenance', 'special'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setServiceTab(tab)}
                  className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                    serviceTab === tab
                      ? 'bg-brand text-brand-fg shadow-sm shadow-brand/20'
                      : 'border border-border-subtle bg-surface text-fg-secondary hover:border-brand/50 hover:text-fg'
                  }`}
                >
                  {t(`public:servicesSection.tabs.${tab}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredServices.map((srv) => {
              const meta = SERVICE_META[srv.code] || {
                Icon: IdCard,
                iconBg: 'bg-rose-500/12 text-brand',
              };
              const ServiceIcon = meta.Icon;
              return (
                <Card
                  key={srv.id}
                  className="group flex flex-col justify-between border-border-subtle transition-all duration-200 hover:-translate-y-1 hover:border-brand/45 hover:shadow-lg"
                >
                  <CardBody className="flex h-full flex-col justify-between gap-5">
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${meta.iconBg}`}
                        >
                          <ServiceIcon className="h-6 w-6" />
                        </span>
                        <span className="rounded-full border border-border-subtle bg-surface-subtle px-3 py-1 text-xs font-bold text-fg">
                          <MoneyDisplay piasters={srv.feePiasters} />
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="text-lg font-bold text-fg transition-colors group-hover:text-brand">
                          {pickLocalized(srv.title, language)}
                        </h3>
                        <p className="text-sm leading-relaxed text-fg-secondary">
                          {pickLocalized(srv.description, language)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border-subtle pt-3.5">
                      <span className="text-xs font-medium text-fg-muted">
                        {t('services:catalog.feeLabel')}
                      </span>
                      <Link
                        to={getServiceApplyLink(srv.code)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-brand transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                      >
                        <span>{t('nav.applyNow')}</span>
                        <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                      </Link>
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Seven License Classes Showcase with Custom SVG Vehicle Illustrations */}
      <section
        id="classes"
        className="scroll-mt-20 border-t border-border-subtle bg-surface py-16 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-info-bg px-3.5 py-1 text-xs font-bold text-status-info-fg">
                <IdCard className="h-3.5 w-3.5" />
                {t('nav.licenseClasses')}
              </span>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                {t('public:classesSection.title')}
              </h2>
              <p className="mt-1.5 text-sm text-fg-secondary sm:text-base">
                {t('public:classesSection.subtitle')}
              </p>
            </div>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {classesQuery.isLoading ? (
              <Skeleton className="h-64 w-full sm:col-span-3" />
            ) : (
              liveClasses.map((cls) => (
                <Card
                  key={cls.id}
                  className="group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-brand/45 hover:shadow-lg"
                >
                  <CardBody className="flex flex-1 flex-col justify-between gap-4">
                    <div className="space-y-4">
                      <VehicleIllustration code={cls.code} />

                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-lg font-bold text-fg">
                          {pickLocalized(cls.name, language)}
                        </h3>
                        {cls.isInternationalEligible ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-success-bg px-2.5 py-0.5 text-[11px] font-semibold text-status-success-fg">
                            <ShieldCheck className="h-3 w-3" />
                            {t('admin:configuration.internationalBadge')}
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs leading-relaxed text-fg-secondary">
                        {pickLocalized(cls.description, language)}
                      </p>
                    </div>

                    <div className="space-y-3 border-t border-border-subtle pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="rounded-md bg-surface-subtle px-2.5 py-1 font-semibold text-fg-secondary">
                          {t('services:catalog.minAge', { age: cls.minimumAge })} ·{' '}
                          {t('services:catalog.validity', { years: cls.validityYears })}
                        </span>
                        <span className="text-sm font-extrabold text-brand">
                          <MoneyDisplay piasters={cls.feePiasters} />
                        </span>
                      </div>
                    </div>
                  </CardBody>
                </Card>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 4. Connected 4-Step Digital Journey */}
      <section
        id="steps"
        className="scroll-mt-20 border-t border-border-subtle bg-canvas py-16 text-fg dark:border-white/10 dark:bg-[#081529] dark:text-white sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3.5 py-1 text-xs font-semibold text-brand dark:border-white/15 dark:bg-white/10 dark:text-amber-300">
              {t('nav.howItWorks')}
            </span>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-fg dark:text-white sm:text-3xl">
              {t('public:howItWorks.title')}
            </h2>
            <p className="mt-2 text-sm text-fg-secondary dark:text-slate-300 sm:text-base">
              {t('public:howItWorks.subtitle')}
            </p>
          </div>

          <div className="relative mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-11 hidden h-px w-full bg-gradient-to-r from-transparent via-rose-500/40 to-transparent lg:block"
            />
            {Array.isArray(howItWorksSteps) &&
              howItWorksSteps.map((step, i) => {
                const StepIcon = STEP_ICONS[i % STEP_ICONS.length];
                return (
                  <div
                    key={i}
                    className="relative rounded-2xl border border-border-subtle bg-surface p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-brand/50 dark:border-white/10 dark:bg-[#0e203b]/90 dark:shadow-none dark:hover:border-rose-400/50"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white shadow-md shadow-brand/30">
                        <StepIcon className="h-5 w-5" />
                      </span>
                      <span
                        dir="ltr"
                        className="font-mono-code text-2xl font-black text-fg/10 dark:text-white/18"
                      >
                        0{i + 1}
                      </span>
                    </div>
                    <h3 className="mt-5 text-base font-bold text-fg dark:text-white">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-fg-secondary dark:text-slate-300">
                      {step.desc}
                    </p>
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* 5. Interactive Eligibility & EGP Fee Simulator */}
      <ServiceFeeSimulator
        services={liveServices}
        classes={liveClasses}
        testTypes={liveTestTypes}
      />

      {/* 6. Why Choose DVLD Digital Platform + Citizen Testimonials */}
      <section className="border-t border-border-subtle bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-7xl space-y-16 px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Architectural Civic Center Photo Showcase */}
            <div className="relative lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-border-subtle shadow-xl">
                <img
                  src="/images/civic-center.jpg"
                  alt={t('brand.title')}
                  className="h-80 w-full object-cover sm:h-96"
                />
              </div>
              <div className="mt-4 rounded-2xl border border-border-subtle bg-surface/95 p-4 text-fg shadow-lg backdrop-blur-md dark:border-white/10 dark:bg-[#081529]/92 dark:text-white sm:absolute sm:inset-x-4 sm:bottom-4 sm:mt-0">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-status-success-bg text-status-success-fg dark:bg-emerald-500/20 dark:text-emerald-400">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-fg dark:text-white">
                      {t('public:whyChoose.cardBadgeTitle')}
                    </p>
                    <p className="text-xs text-fg-secondary dark:text-slate-300">
                      {t('public:whyChoose.cardBadgeSubtitle')}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Pillars Grid */}
            <div className="space-y-6 lg:col-span-7">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-status-danger-bg px-3.5 py-1 text-xs font-bold text-brand">
                  {t('public:whyChoose.eyebrow')}
                </span>
                <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                  {t('public:whyChoose.title')}
                </h2>
                <p className="mt-2 text-sm text-fg-secondary sm:text-base">
                  {t('public:whyChoose.subtitle')}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {Array.isArray(whyPillars) &&
                  whyPillars.map((pillar, idx) => {
                    const PillarIcon = PILLAR_ICONS[idx % PILLAR_ICONS.length];
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-border-subtle bg-canvas p-5 transition-colors hover:border-brand/40"
                      >
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/12 text-brand">
                          <PillarIcon className="h-5 w-5" />
                        </span>
                        <h3 className="mt-3.5 text-base font-bold text-fg">{pillar.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-fg-secondary">
                          {pillar.desc}
                        </p>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>

          {/* Citizen Testimonials Strip */}
          {Array.isArray(testimonials) && testimonials.length > 0 ? (
            <div className="space-y-6 border-t border-border-subtle pt-14">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-status-warning-bg px-3.5 py-1 text-xs font-bold text-status-warning-fg">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {t('public:testimonials.eyebrow')}
                  </span>
                  <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-fg">
                    {t('public:testimonials.title')}
                  </h2>
                </div>
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                {testimonials.map((item, idx) => (
                  <Card key={idx} className="bg-canvas">
                    <CardBody className="flex h-full flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-center gap-1 text-amber-400">
                          {[0, 1, 2, 3, 4].map((star) => (
                            <Star key={star} className="h-4 w-4 fill-current" />
                          ))}
                        </div>
                        <p className="text-sm leading-relaxed text-fg-secondary">
                          &ldquo;{item.quote}&rdquo;
                        </p>
                      </div>
                      <div className="flex items-center gap-3 border-t border-border-subtle pt-3.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                          {item.name?.slice(0, 1)}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-fg">{item.name}</p>
                          <p className="text-[11px] text-fg-muted">{item.role}</p>
                        </div>
                      </div>
                    </CardBody>
                  </Card>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {/* 7. Latest Department News & Announcements */}
      <section className="border-t border-border-subtle bg-canvas py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-info-bg px-3.5 py-1 text-xs font-bold text-status-info-fg">
                <Newspaper className="h-3.5 w-3.5" />
                {t('nav.news')}
              </span>
              <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                {t('public:newsPreview.title')}
              </h2>
              <p className="mt-1 text-sm text-fg-secondary">{t('public:newsPreview.subtitle')}</p>
            </div>
            <Link to="/news">
              <Button variant="secondary" size="sm">
                <span>{t('public:newsPreview.viewAll')}</span>
                <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
              </Button>
            </Link>
          </div>

          {newsQuery.isLoading ? (
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              <Skeleton className="h-64 w-full" />
              <Skeleton className="h-64 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : latestNews.length === 0 ? (
            <Card className="mt-8">
              <CardBody className="text-sm text-fg-secondary">
                {t('public:newsPreview.empty')}
              </CardBody>
            </Card>
          ) : (
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {latestNews.map((article) => (
                <Card
                  key={article.id}
                  className="group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-brand/45 hover:shadow-lg"
                >
                  {article.coverImage?.url ? (
                    <img
                      src={`${API_ORIGIN}${article.coverImage.url}`}
                      alt={
                        pickLocalized(article.coverImage.alt, language) ||
                        pickLocalized(article.title, language)
                      }
                      className="h-48 w-full border-b border-border-subtle object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="relative flex h-44 items-center justify-center overflow-hidden border-b border-border-subtle bg-gradient-to-br from-[#081529] via-[#102648] to-[#881337] text-white">
                      <Newspaper className="h-10 w-10 text-white/40" />
                    </div>
                  )}
                  <CardBody className="flex flex-1 flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                        <span>{formatCairoDate(article.publishedAt, language)}</span>
                        {article.isPinned ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-status-warning-bg px-2.5 py-0.5 text-[11px] font-bold text-status-warning-fg">
                            <Pin className="h-3 w-3" />
                            {t('public:newsPreview.pinned')}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-base font-bold text-fg transition-colors group-hover:text-brand">
                        {pickLocalized(article.title, language)}
                      </h3>
                      <p className="line-clamp-3 text-sm leading-relaxed text-fg-secondary">
                        {pickLocalized(article.summary, language)}
                      </p>
                    </div>
                    <Link
                      to={`/news/${article.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-brand"
                    >
                      <span>{t('public:newsPreview.readMore')}</span>
                      <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                    </Link>
                  </CardBody>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 8. Split FAQ & Citizen Support Section */}
      <section className="border-t border-border-subtle bg-surface py-16 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-4 lg:col-span-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-status-danger-bg px-3.5 py-1 text-xs font-bold text-brand">
              <HelpCircle className="h-3.5 w-3.5" />
              FAQ
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              {t('public:faq.title')}
            </h2>
            <p className="text-sm leading-relaxed text-fg-secondary">{t('public:faq.subtitle')}</p>

            <div className="rounded-2xl border border-border-subtle bg-surface-subtle p-5 text-fg shadow-xs dark:border-white/10 dark:bg-[#081529] dark:text-white dark:shadow-md">
              <p className="text-sm font-bold text-fg dark:text-white">{t('public:faq.helpTitle')}</p>
              <p className="mt-1 text-xs leading-relaxed text-fg-secondary dark:text-slate-300">
                {t('public:faq.helpDesc')}
              </p>
              <div className="mt-4 flex items-center gap-2 text-xs font-bold text-brand dark:text-amber-300">
                <PhoneCall className="h-4 w-4 text-brand dark:text-rose-400" />
                <span dir="ltr">16998 · support@dvld.gov.eg</span>
              </div>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-8">
            {Array.isArray(faqItems) &&
              faqItems.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={idx}
                    className={`overflow-hidden rounded-2xl border transition-colors ${
                      isOpen
                        ? 'border-brand/45 bg-canvas shadow-xs'
                        : 'border-border-subtle bg-canvas hover:border-border-strong'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-start text-sm font-bold text-fg"
                    >
                      <span>{item.q}</span>
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                          isOpen
                            ? 'bg-brand text-white'
                            : 'bg-surface-subtle text-fg-secondary'
                        }`}
                      >
                        {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                    {isOpen ? (
                      <div className="border-t border-border-subtle px-5 py-4 text-sm leading-relaxed text-fg-secondary">
                        {item.a}
                      </div>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </div>
      </section>
    </div>
  );
}
