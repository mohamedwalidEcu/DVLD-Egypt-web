import { useQuery } from '@tanstack/react-query';
import { Eye, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

const FILTER_STATUSES = [
  'pending_payment',
  'submitted',
  'in_progress',
  'ready_for_issuance',
  'completed',
  'rejected',
  'cancelled',
];

export function ApplicationsManagementPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.APPLICATIONS_CREATE);

  const [applicationNumber, setApplicationNumber] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams({
    page: String(page),
    limit: '20',
  });
  if (applicationNumber.trim()) queryParams.set('applicationNumber', applicationNumber.trim());
  if (nationalId.trim()) queryParams.set('nationalId', nationalId.trim());
  if (status) queryParams.set('status', status);
  if (channel) queryParams.set('channel', channel);

  const appsQuery = useQuery({
    queryKey: ['applications', 'admin', { applicationNumber, nationalId, status, channel, page }],
    queryFn: () => apiRequest(`${API_ENDPOINTS.APPLICATIONS}?${queryParams.toString()}`),
  });

  const apps = appsQuery.data?.data || [];
  const meta = appsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:applications.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:applications.subtitle')}</p>
        </div>
        {canCreate ? (
          <Link to="/admin/applications/new">
            <Button>
              <Plus className="h-4 w-4" />
              {t('admin:applications.counterIntakeBtn')}
            </Button>
          </Link>
        ) : null}
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-fg-muted" />
              <Input
                dir="ltr"
                className="ps-9 text-start"
                placeholder={t('admin:applications.filterAppNo')}
                value={applicationNumber}
                onChange={(e) => {
                  setApplicationNumber(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Input
              dir="ltr"
              className="text-start"
              inputMode="numeric"
              maxLength={14}
              placeholder={t('admin:applications.filterNid')}
              value={nationalId}
              onChange={(e) => {
                setNationalId(e.target.value.replace(/\D/g, ''));
                setPage(1);
              }}
            />

            <Select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t('admin:applications.allStatuses')}</option>
              {FILTER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {t(`services:statuses.${st}`)}
                </option>
              ))}
            </Select>

            <Select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t('admin:applications.allChannels')}</option>
              <option value="portal">{t('services:channels.portal')}</option>
              <option value="counter">{t('services:channels.counter')}</option>
            </Select>
          </div>

          {appsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : appsQuery.isError ? (
            <ErrorState error={appsQuery.error} onRetry={appsQuery.refetch} />
          ) : apps.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('services:myApps.appNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.nationalId')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.service')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.licenseClass')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.channel')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.status')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.date')}</th>
                    <th className="px-4 py-3 text-end">{t('admin:people.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {apps.map((app) => (
                    <tr key={app.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        {app.applicationNumber}
                      </td>
                      <td className="px-4 py-3">{app.applicant?.fullName || '—'}</td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code text-fg-muted">
                        {app.applicant?.nationalId || '—'}
                      </td>
                      <td className="px-4 py-3">
                        {pickLocalized(app.applicationType?.title, language)}
                      </td>
                      <td className="px-4 py-3">
                        {app.licenseClass ? pickLocalized(app.licenseClass.name, language) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-fg-secondary">
                        {t(`services:channels.${app.channel}`)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={app.status}
                          label={t(`services:statuses.${app.status}`)}
                        />
                      </td>
                      <td className="px-4 py-3 text-fg-muted">
                        {formatCairoDate(app.applicationDate, language)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Link to={`/admin/applications/${app.id}`}>
                          <Button size="sm" variant="secondary">
                            <Eye className="h-3.5 w-3.5" />
                            {t('admin:applications.reviewBtn')}
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border-subtle pt-4 text-sm">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t('actions.back')}
              </Button>
              <span className="text-fg-muted">
                {page} / {meta.totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('actions.next')}
              </Button>
            </div>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
