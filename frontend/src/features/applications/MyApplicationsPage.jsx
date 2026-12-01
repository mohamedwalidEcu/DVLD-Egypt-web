import { useQuery } from '@tanstack/react-query';
import { FileCheck2, FilePlus2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';

const FILTER_STATUSES = [
  '',
  'pending_payment',
  'submitted',
  'in_progress',
  'ready_for_issuance',
  'completed',
  'rejected',
  'cancelled',
];

export function MyApplicationsPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const [statusFilter, setStatusFilter] = useState('');

  const appsQuery = useQuery({
    queryKey: ['me', 'applications', statusFilter],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.ME_APPLICATIONS}${
          statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : ''
        }`
      ),
  });

  const apps = appsQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.myApps')}
        EyebrowIcon={FileCheck2}
        title={t('services:myApps.title')}
        subtitle={t('services:myApps.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.myApps') },
        ]}
        image="/images/civic-center.jpg"
        actions={
          <Link to="/portal/services">
            <Button>
              <FilePlus2 className="h-4 w-4" />
              {t('portal:browseServices')}
            </Button>
          </Link>
        }
      />

      <div className="flex flex-wrap gap-2">
        {FILTER_STATUSES.map((st) => (
          <button
            key={st || 'all'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
              statusFilter === st
                ? 'bg-brand text-brand-fg shadow-xs'
                : 'border border-border-subtle bg-surface text-fg-secondary hover:border-brand/45 hover:text-fg'
            }`}
          >
            {st ? t(`services:statuses.${st}`) : t('services:myApps.all')}
          </button>
        ))}
      </div>

      {appsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : appsQuery.isError ? (
        <ErrorState error={appsQuery.error} onRetry={appsQuery.refetch} />
      ) : apps.length === 0 ? (
        <EmptyState
          action={
            <Link to="/portal/services">
              <Button>{t('portal:browseServices')}</Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <CardBody className="overflow-x-auto p-0 sm:p-0">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-bold text-fg-secondary">
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.appNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.service')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.licenseClass')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.status')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.paidFees')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.date')}</th>
                  <th className="px-4 py-3.5 text-end">{t('admin:people.columns.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {apps.map((app) => (
                  <tr key={app.id} className="transition-colors hover:bg-surface-subtle/60">
                    <td dir="ltr" className="px-4 py-3.5 text-start font-mono-code font-bold text-brand">
                      #{app.applicationNumber}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-fg">
                      {pickLocalized(app.applicationType?.title, language)}
                    </td>
                    <td className="px-4 py-3.5 text-fg-secondary">
                      {app.licenseClass ? pickLocalized(app.licenseClass.name, language) : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        status={app.status}
                        label={t(`services:statuses.${app.status}`)}
                      />
                    </td>
                    <td className="px-4 py-3.5 font-semibold">
                      <MoneyDisplay piasters={app.fees?.paidApplicationFeePiasters || 0} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-fg-muted">
                      {formatCairoDate(app.applicationDate, language)}
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <Link to={`/portal/applications/${app.id}`}>
                        <Button size="sm" variant="secondary">
                          {t('services:myApps.viewDetails')}
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
