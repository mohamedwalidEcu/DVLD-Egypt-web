import { useQuery } from '@tanstack/react-query';
import { CreditCard } from 'lucide-react';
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
import { formatCairoDateTime } from '../../lib/formatters/dates.js';

export function PaymentsPage() {
  const { t } = useTranslation();
  const { language } = useLocale();

  const paymentsQuery = useQuery({
    queryKey: ['me', 'payments'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_PAYMENTS),
  });

  const payments = paymentsQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.payments')}
        EyebrowIcon={CreditCard}
        title={t('services:payments.title')}
        subtitle={t('services:payments.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.payments') },
        ]}
        image="/images/hero-boulevard.jpg"
      />

      {paymentsQuery.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : paymentsQuery.isError ? (
        <ErrorState error={paymentsQuery.error} onRetry={paymentsQuery.refetch} />
      ) : payments.length === 0 ? (
        <EmptyState />
      ) : (
        <Card>
          <CardBody className="overflow-x-auto p-0 sm:p-0">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-bold text-fg-secondary">
                  <th className="px-4 py-3.5 text-start">{t('services:payments.receiptNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:myApps.appNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:payments.amount')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:payments.method')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:payments.status')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:payments.date')}</th>
                  <th className="px-4 py-3.5 text-end">{t('admin:people.columns.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {payments.map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-surface-subtle/60">
                    <td dir="ltr" className="px-4 py-3.5 text-start font-mono-code font-bold text-brand">
                      #{p.paymentNumber}
                    </td>
                    <td dir="ltr" className="px-4 py-3.5 text-start font-mono-code">
                      #{p.application?.applicationNumber || '—'}
                    </td>
                    <td className="px-4 py-3.5 font-semibold">
                      <MoneyDisplay piasters={p.amountPiasters} />
                    </td>
                    <td className="px-4 py-3.5">{t(`services:paymentMethods.${p.method}`)}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        status={p.status}
                        label={t(`services:paymentStatuses.${p.status}`)}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-fg-muted">
                      {formatCairoDateTime(p.paidAt || p.createdAt, language)}
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <Link to={`/portal/payments/${p.id}/checkout`}>
                        <Button size="sm" variant={p.status === 'pending' ? 'primary' : 'secondary'}>
                          {p.status === 'pending'
                            ? t('services:payments.checkout')
                            : t('services:payments.viewReceipt')}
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
