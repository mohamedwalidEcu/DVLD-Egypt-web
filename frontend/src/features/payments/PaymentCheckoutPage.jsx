import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';

export function PaymentCheckoutPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();

  const paymentQuery = useQuery({
    queryKey: ['me', 'payments', 'detail', id],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_PAYMENT_BY_ID(id)),
  });

  const simulateMutation = useMutation({
    mutationFn: (outcome) =>
      apiRequest(API_ENDPOINTS.ME_PAYMENT_SIMULATE(id), {
        method: 'POST',
        body: { outcome },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'applications'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'overview'] });
    },
  });

  if (paymentQuery.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (paymentQuery.isError) {
    return <ErrorState error={paymentQuery.error} onRetry={paymentQuery.refetch} />;
  }

  const payment = paymentQuery.data.data;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Card>
        <CardHeader
          title={
            payment.status === 'paid'
              ? t('services:payments.receiptTitle')
              : t('services:payments.checkoutTitle')
          }
          subtitle={
            payment.status === 'pending' ? t('services:payments.checkoutSubtitle') : undefined
          }
          action={
            <StatusBadge
              status={payment.status}
              label={t(`services:paymentStatuses.${payment.status}`)}
            />
          }
        />
        <CardBody className="space-y-5">
          {simulateMutation.isError ? (
            <Alert tone="danger">{t(`errors:${simulateMutation.error.code}`)}</Alert>
          ) : null}

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-fg-muted">{t('services:payments.receiptNumber')}</dt>
              <dd dir="ltr" className="font-mono-code font-semibold text-start">
                #{payment.paymentNumber}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-fg-muted">{t('services:myApps.appNumber')}</dt>
              <dd dir="ltr" className="font-mono-code font-semibold text-start">
                #{payment.application?.applicationNumber}
              </dd>
            </div>
            {payment.providerReference ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-fg-muted">{t('services:payments.providerRef')}</dt>
                <dd dir="ltr" className="font-mono-code text-xs text-start">
                  {payment.providerReference}
                </dd>
              </div>
            ) : null}
            {payment.paidAt ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-fg-muted">{t('services:payments.date')}</dt>
                <dd className="text-xs">{formatCairoDateTime(payment.paidAt, language)}</dd>
              </div>
            ) : null}
          </dl>

          {/* Itemized EGP Breakdown */}
          <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-subtle/50 px-4">
            {(payment.items || []).map((item, idx) => (
              <div key={idx} className="flex items-center justify-between py-3 text-sm">
                <span>{pickLocalized(item.description, language)}</span>
                <MoneyDisplay piasters={item.amountPiasters} />
              </div>
            ))}
            <div className="flex items-center justify-between py-3 text-base font-bold">
              <span>{t('services:payments.amount')}</span>
              <MoneyDisplay piasters={payment.amountPiasters} className="text-brand" />
            </div>
          </div>

          {payment.status === 'pending' ? (
            <div className="no-print flex flex-wrap gap-3">
              <Button
                className="flex-1"
                loading={simulateMutation.isPending}
                onClick={() => simulateMutation.mutate('paid')}
              >
                <CreditCard className="h-4 w-4" />
                {t('services:payments.confirmPaid')}
              </Button>
              <Button
                variant="secondary"
                loading={simulateMutation.isPending}
                onClick={() => simulateMutation.mutate('failed')}
              >
                {t('services:payments.simulateFail')}
              </Button>
            </div>
          ) : (
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              {payment.status === 'paid' ? (
                <div className="flex items-center gap-2 text-sm font-medium text-status-success-fg">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>{t('services:paymentStatuses.paid')}</span>
                </div>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  {t('services:payments.printReceipt')}
                </Button>
                <Link to={`/portal/applications/${payment.applicationId}`}>
                  <Button size="sm">{t('services:myApps.viewDetails')}</Button>
                </Link>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
