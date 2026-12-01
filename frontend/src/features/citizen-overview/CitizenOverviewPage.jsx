import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CreditCard,
  FileCheck2,
  FilePlus2,
  FolderKanban,
  IdCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatMobileForDisplay } from '../../lib/validators/egyptianPhone.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function CitizenOverviewPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const user = useAuthStore((s) => s.user);

  const overviewQuery = useQuery({
    queryKey: ['me', 'overview'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_OVERVIEW),
  });

  const stats = overviewQuery.data?.data;
  const verificationStatus =
    stats?.identityVerification?.status || user?.identityVerification?.status || 'unverified';

  const kpiCards = [
    {
      to: '/portal/applications',
      label: t('portal:stats.activeApps'),
      value: stats?.activeApplicationsCount ?? 0,
      Icon: FolderKanban,
      iconTone: 'bg-rose-500/12 text-brand',
    },
    {
      to: '/portal/appointments',
      label: t('portal:stats.upcomingAppointments'),
      value: stats?.upcomingAppointmentsCount ?? 0,
      Icon: CalendarClock,
      iconTone: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    },
    {
      to: '/portal/licenses',
      label: t('portal:stats.activeLicenses'),
      value: stats?.activeLicensesCount ?? 0,
      Icon: IdCard,
      iconTone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    },
    {
      to: '/portal/payments',
      label: t('portal:stats.pendingPayments'),
      value: stats?.pendingPaymentsCount ?? 0,
      Icon: CreditCard,
      iconTone: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    },
    {
      to: '/portal/applications',
      label: t('portal:stats.completedApps'),
      value: stats?.completedApplicationsCount ?? 0,
      Icon: FileCheck2,
      iconTone: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.portal')}
        EyebrowIcon={ShieldCheck}
        title={t('portal:welcome', {
          name:
            language === 'en'
              ? user?.person?.nameEn?.first || user?.person?.name?.first || ''
              : user?.person?.name?.first || '',
        })}
        subtitle={t('portal:subtitle')}
        image="/images/hero-boulevard.jpg"
        actions={
          <>
            <Link to="/portal/services">
              <Button>
                <FilePlus2 className="h-4 w-4" />
                {t('portal:browseServices')}
              </Button>
            </Link>
            <Link to="/portal/notifications">
              <button
                type="button"
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-fg backdrop-blur-xs transition-colors hover:bg-surface-subtle dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <Bell className="h-4 w-4 text-brand dark:text-amber-300" />
                <span>{t('portal:notifications.title')}</span>
                {(stats?.unreadNotificationsCount || 0) > 0 ? (
                  <span className="rounded-full bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {stats.unreadNotificationsCount}
                  </span>
                ) : null}
              </button>
            </Link>
            <Link to="/portal/profile">
              <button
                type="button"
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-fg backdrop-blur-xs transition-colors hover:bg-surface-subtle dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <User className="h-4 w-4 text-fg-secondary dark:text-slate-200" />
                <span>{t('portal:goToProfile')}</span>
              </button>
            </Link>
          </>
        }
      />

      {(stats?.activeDetentionsCount || 0) > 0 ? (
        <Alert tone="warning" title={t('portal:detentionAlertTitle')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-4 w-4 shrink-0" />
              {t('portal:detentionAlertBody', { count: stats.activeDetentionsCount })}
            </span>
            <Link to="/portal/licenses" className="font-bold text-brand underline">
              {t('portal:viewDetentionsLink')}
            </Link>
          </div>
        </Alert>
      ) : null}

      {/* Live Overview KPI Cards */}
      {overviewQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpiCards.map((kpi) => {
            const KpiIcon = kpi.Icon;
            return (
              <Link key={kpi.label} to={kpi.to}>
                <Card className="h-full transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md">
                  <CardBody className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-fg-muted">{kpi.label}</p>
                      <p className="mt-1.5 text-2xl font-extrabold text-fg tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${kpi.iconTone}`}
                    >
                      <KpiIcon className="h-5 w-5" />
                    </span>
                  </CardBody>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {/* Quick Citizen Actions Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            to: '/portal/apply/NEW_LOCAL_LICENSE',
            title: t('services:serviceNames.NEW_LOCAL_LICENSE'),
            subtitle: t('services:catalog.applyNow'),
            Icon: IdCard,
          },
          {
            to: '/portal/apply/RENEW_LICENSE',
            title: t('services:serviceNames.RENEW_LICENSE'),
            subtitle: t('services:catalog.applyNow'),
            Icon: RefreshCw,
          },
          {
            to: '/portal/appointments',
            title: t('services:appointments.title'),
            subtitle: t('services:appointments.subtitle'),
            Icon: CalendarClock,
          },
        ].map((quick) => {
          const QuickIcon = quick.Icon;
          return (
            <Link key={quick.to} to={quick.to}>
              <Card className="group h-full transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/45 hover:shadow-md">
                <CardBody className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#081529] text-white">
                      <QuickIcon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-fg group-hover:text-brand">
                        {quick.title}
                      </p>
                      <p className="line-clamp-1 text-xs text-fg-muted">{quick.subtitle}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
                </CardBody>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Registered Civil Identity Summary */}
      <Card>
        <CardHeader
          title={t('portal:accountSummary')}
          action={
            <StatusBadge
              status={verificationStatus}
              label={`${t('portal:identityStatus')}: ${t(`status.${verificationStatus}`)}`}
            />
          }
        />
        <CardBody>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-surface-subtle/70 p-3.5">
              <dt className="text-xs text-fg-muted">{t('portal:nationalId')}</dt>
              <dd dir="ltr" className="mt-1 text-start font-mono-code text-sm font-bold text-fg">
                {user?.person?.nationalId}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-3.5">
              <dt className="text-xs text-fg-muted">{t('portal:personNumber')}</dt>
              <dd dir="ltr" className="mt-1 text-start font-mono-code text-sm font-bold text-fg">
                #{user?.person?.personNumber}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-3.5">
              <dt className="text-xs text-fg-muted">{t('portal:phone')}</dt>
              <dd dir="ltr" className="mt-1 text-start font-mono-code text-sm font-bold text-fg">
                {formatMobileForDisplay(user?.person?.phone)}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-3.5">
              <dt className="text-xs text-fg-muted">{t('portal:email')}</dt>
              <dd dir="ltr" className="mt-1 truncate text-start text-sm font-bold text-fg">
                {user?.email || '—'}
              </dd>
            </div>
          </dl>
        </CardBody>
      </Card>
    </div>
  );
}
