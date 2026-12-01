import { useQuery } from '@tanstack/react-query';
import { Globe } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';

export function InternationalLicensesPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const [intlNumber, setIntlNumber] = useState('');

  const intlQuery = useQuery({
    queryKey: ['international-licenses', 'admin', intlNumber],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.INTERNATIONAL_LICENSES}${
          intlNumber.trim()
            ? `?internationalLicenseNumber=${encodeURIComponent(intlNumber.trim())}`
            : ''
        }`
      ),
  });

  const items = intlQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fg">{t('admin:international.title')}</h1>
        <p className="mt-1 text-sm text-fg-secondary">{t('admin:international.subtitle')}</p>
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="max-w-xs">
            <Input
              dir="ltr"
              className="text-start"
              placeholder={t('admin:international.searchNumber')}
              value={intlNumber}
              onChange={(e) => setIntlNumber(e.target.value.replace(/\D/g, ''))}
            />
          </div>

          {intlQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : intlQuery.isError ? (
            <ErrorState error={intlQuery.error} onRetry={intlQuery.refetch} />
          ) : items.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('services:licenses.intlNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('services:licenses.localRefNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('services:licenses.issueDate')}</th>
                    <th className="px-4 py-3 text-start">{t('services:licenses.expiryDate')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="h-4 w-4 text-brand" />#{item.internationalLicenseNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {item.holder?.fullNameEn || item.holder?.fullName || '—'}
                        </div>
                        <div className="text-xs text-fg-muted">{item.holder?.nationalId}</div>
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code">
                        #{item.localLicenseNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-fg-muted">
                        {formatCairoDate(item.issueDate, language)}
                      </td>
                      <td className="px-4 py-3 text-xs text-fg-muted">
                        {formatCairoDate(item.expirationDate, language)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={item.derivedStatus}
                          label={t(`services:licenses.derivedStatuses.${item.derivedStatus}`)}
                        />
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
