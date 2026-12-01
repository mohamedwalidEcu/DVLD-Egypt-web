import { useQuery } from '@tanstack/react-query';
import { Eye, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';

export function DriversRegistryPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const [search, setSearch] = useState('');

  const driversQuery = useQuery({
    queryKey: ['drivers', 'admin', search],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.DRIVERS}${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`
      ),
  });

  const drivers = driversQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fg">{t('admin:drivers.title')}</h1>
        <p className="mt-1 text-sm text-fg-secondary">{t('admin:drivers.subtitle')}</p>
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-fg-muted" />
            <Input
              className="ps-9"
              placeholder={t('admin:drivers.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {driversQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : driversQuery.isError ? (
            <ErrorState error={driversQuery.error} onRetry={driversQuery.refetch} />
          ) : drivers.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('admin:drivers.driverNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.nationalId')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:drivers.activeLicenses')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:drivers.totalLicenses')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.date')}</th>
                    <th className="px-4 py-3 text-end">{t('admin:people.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {drivers.map((d) => (
                    <tr key={d.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        #{d.driverNumber}
                      </td>
                      <td className="px-4 py-3 font-medium">{d.person?.fullName || '—'}</td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code text-fg-muted">
                        {d.person?.nationalId || '—'}
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-semibold text-status-success-fg">
                        {d.activeLicenses}
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code">
                        {d.totalLicenses}
                      </td>
                      <td className="px-4 py-3 text-fg-muted">
                        {formatCairoDate(d.createdAt, language)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Link to={`/admin/licenses?driverId=${d.id}`}>
                          <Button size="sm" variant="secondary">
                            <Eye className="h-3.5 w-3.5" />
                            {t('admin:sidebar.licenses')}
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
