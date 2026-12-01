import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  IdCard,
  LayoutDashboard,
  Lock,
  ScrollText,
  Shield,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatEGP } from '../../lib/formatters/currency.js';
import { formatCairoDate, formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized, pickPersonDisplayName } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

const DONUT_COLORS = ['#e11d48', '#0f294a', '#059669', '#d97706', '#2563eb', '#7c3aed', '#0d9488'];

export function AdminDashboardPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const user = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);

  const [days, setDays] = useState(30);
  const [activeQueueTab, setActiveQueueTab] = useState('awaitingReview');
  const canViewDashboard = hasPermission(PERMISSIONS.DASHBOARD_VIEW);

  const statsQuery = useQuery({
    queryKey: ['admin', 'dashboard', 'stats', days],
    queryFn: () => apiRequest(`${API_ENDPOINTS.DASHBOARD_STATS}?days=${days}`),
    enabled: canViewDashboard,
  });

  const queuesQuery = useQuery({
    queryKey: ['admin', 'dashboard', 'queues'],
    queryFn: () => apiRequest(API_ENDPOINTS.DASHBOARD_QUEUES),
    enabled: canViewDashboard,
  });

  const stats = statsQuery.data?.data;
  const kpis = stats?.kpis;
  const charts = stats?.charts;
  const queues = queuesQuery.data?.data;

  const serviceChartData = (charts?.applicationsByType || []).map((row) => ({
    name: t(`services:serviceNames.${row.type}`, { defaultValue: row.type }),
    count: row.count,
  }));

  const passRateChartData = (charts?.testPassRates || []).map((row) => ({
    name: t(`services:testNames.${row.testTypeCode}`, { defaultValue: row.testTypeCode }),
    passRate: row.passRate,
    passed: row.passed,
    failed: row.failed,
  }));

  const revenueChartData = (charts?.revenueByDay || []).map((row) => ({
    date: row.date,
    amountEGP: Math.round((row.amountPiasters || 0) / 100),
    amountPiasters: row.amountPiasters || 0,
    count: row.count,
  }));

  const queueTabs = [
    {
      key: 'awaitingReview',
      label: t('admin:dashboard.queues.awaitingReview'),
      count: queues?.awaitingReview?.length || 0,
    },
    {
      key: 'readyForIssuance',
      label: t('admin:dashboard.queues.readyForIssuance'),
      count: queues?.readyForIssuance?.length || 0,
    },
    {
      key: 'todaysAppointments',
      label: t('admin:dashboard.queues.todaysAppointments'),
      count: queues?.todaysAppointments?.length || 0,
    },
    {
      key: 'pendingDocuments',
      label: t('admin:dashboard.queues.pendingDocuments'),
      count: queues?.pendingDocuments?.length || 0,
    },
    {
      key: 'activeDetentions',
      label: t('admin:dashboard.queues.activeDetentions'),
      count: queues?.activeDetentions?.length || 0,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Modern Command Hero Header */}
      <PageHeroBanner
        compact
        eyebrow={t('nav.adminPanel')}
        EyebrowIcon={LayoutDashboard}
        title={t('admin:dashboard.title')}
        subtitle={t('admin:dashboard.subtitle', {
          name: pickPersonDisplayName(user?.person, language) || user?.username,
        })}
        image="/images/civic-center.jpg"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                  days === d
                    ? 'bg-brand text-white shadow-sm shadow-brand/30'
                    : 'border border-border-strong bg-surface text-fg-secondary hover:bg-surface-subtle hover:text-fg dark:border-white/20 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20 dark:hover:text-white'
                }`}
              >
                {t('admin:dashboard.lastDays', { count: d })}
              </button>
            ))}
          </div>
        }
      />

      {/* Assigned Staff Role Badges */}
      <div className="flex flex-wrap gap-2">
        {(user?.roles || []).map((role) => (
          <span
            key={role.id}
            className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-status-danger-bg px-3 py-1 text-xs font-bold text-brand"
          >
            <Shield className="h-3.5 w-3.5" />
            {pickLocalized(role.name, language)}
          </span>
        ))}
      </div>

      {!canViewDashboard ? (
        <Card>
          <CardHeader title={t('admin:dashboard.quickLinks')} />
          <CardBody className="flex flex-wrap gap-3">
            {hasAnyPermission([PERMISSIONS.APPLICATIONS_VIEW, PERMISSIONS.APPLICATIONS_CREATE]) ? (
              <Link to="/admin/applications">
                <Button size="sm">{t('admin:sidebar.applications')}</Button>
              </Link>
            ) : null}
            {hasAnyPermission([PERMISSIONS.TESTS_RECORD, PERMISSIONS.APPOINTMENTS_VIEW]) ? (
              <Link to="/admin/examiner-queue">
                <Button variant="secondary" size="sm">
                  {t('admin:sidebar.examiner')}
                </Button>
              </Link>
            ) : null}
            {hasAnyPermission([PERMISSIONS.USERS_VIEW, PERMISSIONS.USERS_MANAGE]) ? (
              <Link to="/admin/users">
                <Button variant="secondary" size="sm">
                  <Users className="h-4 w-4" />
                  {t('admin:sidebar.users')}
                </Button>
              </Link>
            ) : null}
          </CardBody>
        </Card>
      ) : statsQuery.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-72 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        </div>
      ) : statsQuery.isError ? (
        <ErrorState error={statsQuery.error} onRetry={statsQuery.refetch} />
      ) : (
        <>
          {/* Primary 4-KPI Executive Cards with Sparklines */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="relative overflow-hidden">
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-fg-muted">
                      {t('admin:dashboard.kpis.newAppsToday')}
                    </p>
                    <p className="mt-1 text-3xl font-extrabold text-fg tabular-nums">
                      {kpis?.newApplicationsToday ?? 0}
                    </p>
                  </div>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-brand">
                    <FileText className="h-6 w-6" />
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <span className="text-fg-secondary">
                    {t('admin:dashboard.kpis.pendingReview')}:{' '}
                    <strong className="text-fg">{kpis?.pendingReviewCount ?? 0}</strong>
                  </span>
                  <svg viewBox="0 0 60 18" className="h-4 w-14 text-brand" fill="none" aria-hidden="true">
                    <path d="M2 14 L16 10 L30 12 L44 5 L58 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
              </CardBody>
            </Card>

            <Card className="relative overflow-hidden">
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-fg-muted">
                      {t('admin:dashboard.kpis.readyForIssuance')}
                    </p>
                    <p className="mt-1 text-3xl font-extrabold text-status-success-fg tabular-nums">
                      {kpis?.readyForIssuanceCount ?? 0}
                    </p>
                  </div>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    <ClipboardCheck className="h-6 w-6" />
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <span className="text-fg-secondary">
                    {t('admin:dashboard.kpis.todaysTests')}:{' '}
                    <strong className="text-fg">{kpis?.todaysTestsCount ?? 0}</strong>
                  </span>
                  <svg viewBox="0 0 60 18" className="h-4 w-14 text-emerald-500" fill="none" aria-hidden="true">
                    <path d="M2 15 L18 11 L32 13 L46 6 L58 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
              </CardBody>
            </Card>

            <Card className="relative overflow-hidden">
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-fg-muted">
                      {t('admin:dashboard.kpis.activeLicenses')}
                    </p>
                    <p className="mt-1 text-3xl font-extrabold text-fg tabular-nums">
                      {kpis?.activeLicensesCount ?? 0}
                    </p>
                  </div>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                    <IdCard className="h-6 w-6" />
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <span className="font-medium text-status-warning-fg">
                    {t('admin:dashboard.kpis.expiringSoon')}: {kpis?.expiringSoonLicensesCount ?? 0}
                  </span>
                  <svg viewBox="0 0 60 18" className="h-4 w-14 text-sky-500" fill="none" aria-hidden="true">
                    <path d="M2 13 L15 9 L28 10 L42 6 L58 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
              </CardBody>
            </Card>

            <Card className="relative overflow-hidden">
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-fg-muted">
                      {t('admin:dashboard.kpis.todaysRevenue')}
                    </p>
                    <p className="mt-1 text-xl font-extrabold text-status-success-fg tabular-nums">
                      <MoneyDisplay piasters={kpis?.todaysRevenuePiasters ?? 0} />
                    </p>
                  </div>
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
                    <Banknote className="h-6 w-6" />
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                  <span className="text-fg-secondary">
                    {t('admin:dashboard.kpis.periodRevenue')}:{' '}
                    <MoneyDisplay
                      piasters={kpis?.periodRevenuePiasters ?? 0}
                      className="font-bold text-fg"
                    />
                  </span>
                </div>
              </CardBody>
            </Card>
          </div>

          {/* Secondary Metric Strip */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="bg-surface-subtle/60">
              <CardBody className="flex items-center justify-between py-3.5">
                <span className="text-xs font-semibold text-fg-secondary">
                  {t('admin:dashboard.kpis.inProgress')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-fg tabular-nums">
                  <Clock className="h-4 w-4 text-brand" />
                  {kpis?.inProgressCount ?? 0}
                </span>
              </CardBody>
            </Card>

            <Card className="bg-surface-subtle/60">
              <CardBody className="flex items-center justify-between py-3.5">
                <span className="text-xs font-semibold text-fg-secondary">
                  {t('admin:dashboard.kpis.issuedPeriod')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-status-success-fg tabular-nums">
                  <CheckCircle2 className="h-4 w-4" />
                  {kpis?.issuedLicensesPeriodCount ?? 0}
                </span>
              </CardBody>
            </Card>

            <Card className="bg-surface-subtle/60">
              <CardBody className="flex items-center justify-between py-3.5">
                <span className="text-xs font-semibold text-fg-secondary">
                  {t('admin:dashboard.kpis.activeDetentions')}
                </span>
                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-status-danger-fg tabular-nums">
                  <Lock className="h-4 w-4" />
                  {kpis?.activeDetentionsCount ?? 0}
                </span>
              </CardBody>
            </Card>
          </div>

          {/* Recharts Analytics: Area Revenue Chart + Donut Service Distribution */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader title={t('admin:dashboard.charts.revenueTrend')} />
              <CardBody>
                {revenueChartData.length === 0 ? (
                  <p className="py-12 text-center text-sm text-fg-muted">
                    {t('admin:dashboard.charts.noData')}
                  </p>
                ) : (
                  <div className="h-68 w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={revenueChartData}>
                        <defs>
                          <linearGradient id="dvldRevGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#e11d48" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(val, _name, item) => [
                            formatEGP(item?.payload?.amountPiasters ?? Number(val) * 100, language),
                            t('admin:dashboard.charts.revenueLabel'),
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="amountEGP"
                          stroke="#e11d48"
                          fill="url(#dvldRevGradient)"
                          strokeWidth={2.5}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardBody>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader title={t('admin:dashboard.charts.appsByType')} />
              <CardBody>
                {serviceChartData.length === 0 ? (
                  <p className="py-12 text-center text-sm text-fg-muted">
                    {t('admin:dashboard.charts.noData')}
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="h-48 w-full" dir="ltr">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={serviceChartData}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={48}
                            outerRadius={76}
                            paddingAngle={3}
                          >
                            {serviceChartData.map((entry, idx) => (
                              <Cell
                                key={entry.name}
                                fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                      {serviceChartData.map((item, idx) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle/70 px-2.5 py-1.5"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                            />
                            <span className="truncate font-medium text-fg-secondary">
                              {item.name}
                            </span>
                          </span>
                          <span className="font-bold text-fg tabular-nums">{item.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>

          {/* Test Pass Rates Chart */}
          <Card>
            <CardHeader title={t('admin:dashboard.charts.testPassRates')} />
            <CardBody>
              {passRateChartData.length === 0 ? (
                <p className="py-8 text-center text-sm text-fg-muted">
                  {t('admin:dashboard.charts.noData')}
                </p>
              ) : (
                <div className="grid gap-6 lg:grid-cols-3 lg:items-center">
                  <div className="h-56 w-full lg:col-span-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={passRateChartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                        <Tooltip
                          formatter={(v) => [`${v}%`, t('admin:dashboard.charts.passRateLabel')]}
                        />
                        <Bar dataKey="passRate" fill="#059669" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-3">
                    {passRateChartData.map((row) => (
                      <div
                        key={row.name}
                        className="space-y-2 rounded-xl border border-border-subtle bg-surface-subtle/70 p-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-bold text-fg">{row.name}</p>
                            <p className="text-xs text-fg-muted">
                              {t('admin:dashboard.charts.passedFailed', {
                                passed: row.passed,
                                failed: row.failed,
                              })}
                            </p>
                          </div>
                          <span className="text-lg font-extrabold text-status-success-fg tabular-nums">
                            {row.passRate}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, row.passRate || 0))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Role-Specific Action Queues */}
          <Card>
            <CardHeader
              title={t('admin:dashboard.queues.title')}
              action={
                hasPermission(PERMISSIONS.AUDIT_VIEW) ? (
                  <Link to="/admin/audit-logs">
                    <Button variant="secondary" size="sm">
                      <ScrollText className="h-4 w-4" />
                      {t('admin:sidebar.auditLogs')}
                    </Button>
                  </Link>
                ) : null
              }
            />
            <CardBody className="space-y-4">
              <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
                {queueTabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveQueueTab(tab.key)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
                      activeQueueTab === tab.key
                        ? 'bg-brand text-brand-fg shadow-xs'
                        : 'bg-surface-subtle text-fg-secondary hover:text-fg'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="rounded-full bg-black/15 px-1.5 py-0.5 text-[10px] tabular-nums">
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              {queuesQuery.isLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : (
                <div className="divide-y divide-border-subtle">
                  {activeQueueTab === 'awaitingReview' &&
                    (queues?.awaitingReview?.length ? (
                      queues.awaitingReview.map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                        >
                          <div>
                            <p className="text-sm font-bold text-fg">
                              #{app.applicationNumber} —{' '}
                              {t(`services:serviceNames.${app.type}`, { defaultValue: app.type })}
                            </p>
                            <p className="text-xs text-fg-muted">
                              {app.applicant?.fullName} •{' '}
                              {formatCairoDate(app.applicationDate, language)}
                            </p>
                          </div>
                          <Link to={`/admin/applications/${app.id}`}>
                            <Button size="sm" variant="secondary">
                              {t('admin:dashboard.queues.openReview')}
                            </Button>
                          </Link>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-sm text-fg-muted">
                        {t('admin:dashboard.queues.empty')}
                      </p>
                    ))}

                  {activeQueueTab === 'readyForIssuance' &&
                    (queues?.readyForIssuance?.length ? (
                      queues.readyForIssuance.map((app) => (
                        <div
                          key={app.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                        >
                          <div>
                            <p className="text-sm font-bold text-fg">
                              #{app.applicationNumber} —{' '}
                              {t(`services:serviceNames.${app.type}`, { defaultValue: app.type })}
                            </p>
                            <p className="text-xs text-fg-muted">
                              {app.applicant?.fullName} •{' '}
                              {formatCairoDateTime(app.lastStatusDate, language)}
                            </p>
                          </div>
                          <Link to={`/admin/applications/${app.id}`}>
                            <Button size="sm">{t('admin:dashboard.queues.openIssuance')}</Button>
                          </Link>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-sm text-fg-muted">
                        {t('admin:dashboard.queues.empty')}
                      </p>
                    ))}

                  {activeQueueTab === 'todaysAppointments' &&
                    (queues?.todaysAppointments?.length ? (
                      queues.todaysAppointments.map((appt) => (
                        <div
                          key={appt.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <CalendarClock className="h-4 w-4 text-brand" />
                            <div>
                              <p className="text-sm font-bold text-fg">
                                #{appt.appointmentNumber} —{' '}
                                {pickLocalized(appt.testTypeTitle, language)}
                              </p>
                              <p className="text-xs text-fg-muted">
                                {appt.applicant?.fullName} •{' '}
                                {formatCairoDateTime(appt.appointmentDate, language)}
                              </p>
                            </div>
                          </div>
                          <Link to="/admin/examiner-queue">
                            <Button size="sm" variant="secondary">
                              {t('admin:dashboard.queues.openExaminer')}
                            </Button>
                          </Link>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-sm text-fg-muted">
                        {t('admin:dashboard.queues.empty')}
                      </p>
                    ))}

                  {activeQueueTab === 'pendingDocuments' &&
                    (queues?.pendingDocuments?.length ? (
                      queues.pendingDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                        >
                          <div>
                            <p className="text-sm font-bold text-fg">
                              {t(`documents.types.${doc.type}`, { defaultValue: doc.type })}
                            </p>
                            <p className="text-xs text-fg-muted">
                              {doc.applicant?.fullName} •{' '}
                              {formatCairoDateTime(doc.createdAt, language)}
                            </p>
                          </div>
                          <Link to={`/admin/people/${doc.personId}`}>
                            <Button size="sm" variant="secondary">
                              {t('admin:dashboard.queues.openPerson')}
                            </Button>
                          </Link>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-sm text-fg-muted">
                        {t('admin:dashboard.queues.empty')}
                      </p>
                    ))}

                  {activeQueueTab === 'activeDetentions' &&
                    (queues?.activeDetentions?.length ? (
                      queues.activeDetentions.map((det) => (
                        <div
                          key={det.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <AlertTriangle className="h-4 w-4 text-status-danger-fg" />
                            <div>
                              <p className="text-sm font-bold text-fg">
                                #{det.detentionNumber} ({det.licenseNumber})
                              </p>
                              <p className="text-xs text-fg-muted">
                                {det.driver?.fullName} •{' '}
                                <MoneyDisplay piasters={det.fineFeesPiasters} />
                              </p>
                            </div>
                          </div>
                          <Link to="/admin/detentions">
                            <Button size="sm" variant="secondary">
                              {t('admin:dashboard.queues.openDetentions')}
                            </Button>
                          </Link>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-sm text-fg-muted">
                        {t('admin:dashboard.queues.empty')}
                      </p>
                    ))}
                </div>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
