import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CreditCard, FilePlus2, RotateCcw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { formatSlotLocation, pickLocalized } from '../../lib/formatters/localizedField.js';
import { SlotPickerModal } from './SlotPickerModal.jsx';

export function MyAppointmentsPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rebookTarget, setRebookTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const apptsQuery = useQuery({
    queryKey: ['me', 'test-appointments'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_TEST_APPOINTMENTS),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }) =>
      apiRequest(API_ENDPOINTS.ME_TEST_APPOINTMENT_CANCEL(id), {
        method: 'POST',
        body: { reason: reason || undefined },
      }),
    onSuccess: () => {
      setCancelTarget(null);
      setCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  const appts = apptsQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.appointments')}
        EyebrowIcon={CalendarClock}
        title={t('services:appointments.title')}
        subtitle={t('services:appointments.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.appointments') },
        ]}
        image="/images/civic-center.jpg"
        actions={
          <Link to="/portal/applications">
            <Button>{t('nav.myApps')}</Button>
          </Link>
        }
      />

      {apptsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : apptsQuery.isError ? (
        <ErrorState error={apptsQuery.error} onRetry={apptsQuery.refetch} />
      ) : appts.length === 0 ? (
        <EmptyState />
      ) : (
        <Card>
          <CardBody className="overflow-x-auto p-0 sm:p-0">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-bold text-fg-secondary">
                  <th className="px-4 py-3.5 text-start">{t('services:appointments.apptNumber')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:appointments.testName')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:appointments.dateTime')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:appointments.location')}</th>
                  <th className="px-4 py-3.5 text-start">{t('services:appointments.status')}</th>
                  <th className="px-4 py-3.5 text-end">{t('services:appointments.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {appts.map((a) => {
                  const isOpen =
                    !a.isLocked && (a.status === 'pending_payment' || a.status === 'scheduled');
                  const canCancelUnpaid =
                    !a.isLocked && a.status === 'pending_payment' && !(a.paidFeesPiasters > 0);
                  const canRebookNoShow = a.status === 'no_show' && a.canRebook;
                  const isAppCancelledAfterNoShow =
                    a.status === 'no_show' &&
                    a.application?.status === 'cancelled' &&
                    a.application?.type !== 'RETAKE_TEST';

                  return (
                    <tr key={a.id} className="transition-colors hover:bg-surface-subtle/60">
                      <td
                        dir="ltr"
                        className="px-4 py-3.5 text-start font-mono-code font-bold text-brand"
                      >
                        #{a.appointmentNumber}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-fg">
                          {pickLocalized(a.testType?.title, language)}
                        </div>
                        {a.application ? (
                          <Link
                            to={`/portal/applications/${a.application.id}`}
                            className="text-xs font-semibold text-brand hover:underline"
                          >
                            #{a.application.applicationNumber}
                          </Link>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-fg-secondary">
                        {formatCairoDateTime(a.appointmentDate, language)}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-fg-muted">
                        {formatSlotLocation(a.slot?.location, language)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          status={a.status}
                          label={t(`services:tests.appointmentStatuses.${a.status}`)}
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {a.status === 'pending_payment' && a.paymentId ? (
                            <Link to={`/portal/payments/${a.paymentId}/checkout`}>
                              <Button size="sm">
                                <CreditCard className="h-3.5 w-3.5" />
                                {t('services:myApps.payNow')}
                              </Button>
                            </Link>
                          ) : a.isCashAtUnit ? (
                            <span className="rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-fg-secondary">
                              {t('services:tests.cashAtUnitBadge')}
                            </span>
                          ) : null}

                          {isOpen && a.canCitizenSelfBook !== false ? (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setRescheduleTarget(a)}
                              >
                                <CalendarClock className="h-3.5 w-3.5" />
                                {t('services:appointments.rescheduleBtn')}
                              </Button>
                              {canCancelUnpaid ? (
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => setCancelTarget(a)}
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  {t('services:appointments.cancelBtn')}
                                </Button>
                              ) : null}
                            </>
                          ) : null}

                          {canRebookNoShow ? (
                            a.canCitizenSelfBook ? (
                              <Button
                                size="sm"
                                variant={a.rebookRequiresFee ? 'primary' : 'secondary'}
                                onClick={() => setRebookTarget(a)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {a.rebookRequiresFee
                                  ? t('services:tests.rebookPaidBtn')
                                  : t('services:tests.rebookFreeBtn')}
                              </Button>
                            ) : (
                              <span className="rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs text-fg-secondary">
                                {t('services:tests.awaitingSlotAssignment')}
                              </span>
                            )
                          ) : isAppCancelledAfterNoShow ? (
                            <Link to={`/portal/apply/${a.application.type}`}>
                              <Button size="sm">
                                <FilePlus2 className="h-3.5 w-3.5" />
                                {t('services:details.startNewAppBtn')}
                              </Button>
                            </Link>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {rescheduleTarget ? (
        <SlotPickerModal
          open={Boolean(rescheduleTarget)}
          onOpenChange={(open) => {
            if (!open) setRescheduleTarget(null);
          }}
          mode="reschedule"
          appointmentId={rescheduleTarget.id}
          appointmentNumber={rescheduleTarget.appointmentNumber}
          currentSlotId={rescheduleTarget.slot?.id || null}
          testType={rescheduleTarget.testType}
        />
      ) : null}

      {rebookTarget ? (
        <SlotPickerModal
          open={Boolean(rebookTarget)}
          onOpenChange={(open) => {
            if (!open) setRebookTarget(null);
          }}
          mode={rebookTarget.rebookRequiresFee ? 'rebook_paid' : 'rebook_free'}
          applicationId={rebookTarget.applicationId}
          testType={rebookTarget.testType}
        />
      ) : null}

      {cancelTarget ? (
        <Modal
          open={Boolean(cancelTarget)}
          onOpenChange={(open) => {
            if (!open) setCancelTarget(null);
          }}
          title={t('services:appointments.cancelBtn')}
        >
          <div className="space-y-4">
            {cancelMutation.isError ? (
              <Alert tone="danger">{t(`errors:${cancelMutation.error.code}`)}</Alert>
            ) : null}
            <Input
              placeholder={t('services:details.cancelReason')}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCancelTarget(null)}>
                {t('actions.back')}
              </Button>
              <Button
                variant="destructive"
                loading={cancelMutation.isPending}
                onClick={() =>
                  cancelMutation.mutate({
                    id: cancelTarget.id,
                    reason: cancelReason.trim(),
                  })
                }
              >
                {t('actions.confirm')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
