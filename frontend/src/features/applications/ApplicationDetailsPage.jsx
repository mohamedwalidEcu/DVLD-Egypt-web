import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  FileText,
  Lock,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { DocumentActions } from '../../components/data-display/DocumentActions.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { formatSlotLocation, pickLocalized } from '../../lib/formatters/localizedField.js';
import { SlotPickerModal } from '../testing/SlotPickerModal.jsx';

export function ApplicationDetailsPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [slotModalConfig, setSlotModalConfig] = useState(null);

  const appQuery = useQuery({
    queryKey: ['me', 'applications', 'detail', id],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_APPLICATION_BY_ID(id)),
  });

  const payMutation = useMutation({
    mutationFn: (purpose = 'application_fee') =>
      apiRequest(API_ENDPOINTS.ME_PAYMENTS, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { applicationId: id, purpose },
      }),
    onSuccess: (res) => {
      navigate(`/portal/payments/${res.data.id}/checkout`);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.ME_APPLICATION_CANCEL(id), {
        method: 'POST',
        body: { reason: cancelReason || undefined },
      }),
    onSuccess: () => {
      setCancelOpen(false);
      queryClient.invalidateQueries({ queryKey: ['me', 'applications'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'overview'] });
    },
  });

  if (appQuery.isLoading) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (appQuery.isError) {
    return <ErrorState error={appQuery.error} onRetry={appQuery.refetch} />;
  }

  const app = appQuery.data.data;
  const canCancel =
    app.status === 'pending_payment' && !((app.fees?.paidApplicationFeePiasters || 0) > 0);

  const formatTimelineReason = (reason) => {
    if (!reason) return null;
    if (reason === 'AUTO_CANCELLED_NO_SHOW_LIMIT') {
      return t('services:details.cancelledNoShowLimit');
    }
    return reason;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">
            {t('services:details.title', { number: app.applicationNumber })}
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            {pickLocalized(app.applicationType?.title, language)}
            {app.licenseClass ? ` — ${pickLocalized(app.licenseClass.name, language)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={app.status} label={t(`services:statuses.${app.status}`)} />
          {canCancel ? (
            <Button variant="destructive" size="sm" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" />
              {t('services:details.cancelApp')}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Contextual Next-Action Banner */}
      {app.status === 'pending_payment' ? (
        <Alert tone="warning" title={t('services:details.nextActionPay')}>
          <div className="mt-3">
            <Button
              size="sm"
              loading={payMutation.isPending}
              onClick={() => payMutation.mutate('application_fee')}
            >
              <CreditCard className="h-4 w-4" />
              {t('services:myApps.payNow')}
            </Button>
          </div>
        </Alert>
      ) : app.status === 'submitted' ? (
        <Alert tone="info">{t('services:details.nextActionReview')}</Alert>
      ) : app.status === 'in_progress' ? (
        <Alert tone="info">{t('services:details.nextActionInProgress')}</Alert>
      ) : app.status === 'ready_for_issuance' ? (
        <Alert tone="success" title={t('services:details.nextActionReady')}>
          {!app.issuanceChecklist?.checks?.classFeePaid ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                loading={payMutation.isPending}
                onClick={() => payMutation.mutate('license_fee')}
              >
                <CreditCard className="h-4 w-4" />
                {t('services:details.payClassFee')} (
                <MoneyDisplay piasters={app.issuanceChecklist?.classFeePiasters ?? 0} />)
              </Button>
            </div>
          ) : null}
        </Alert>
      ) : app.status === 'rejected' ? (
        <Alert tone="danger" title={t('services:details.nextActionRejected')}>
          {app.rejectionReason}
        </Alert>
      ) : app.status === 'cancelled' ? (
        <Alert tone="danger" title={t('services:details.nextActionCancelled')}>
          <p>{formatTimelineReason(app.cancellationReason)}</p>
          {app.type !== 'RETAKE_TEST' ? (
            <div className="mt-3">
              <Link to={`/portal/apply/${app.type}`}>
                <Button size="sm">
                  <FilePlus2 className="h-4 w-4" />
                  {t('services:details.startNewAppBtn')}
                </Button>
              </Link>
            </div>
          ) : null}
        </Alert>
      ) : null}

      {/* Required Tests & Sequential Progress */}
      {(app.testProgress?.requiredTests || []).length > 0 &&
      app.status !== 'pending_payment' &&
      app.status !== 'submitted' ? (
        <Card>
          <CardHeader
            title={t('services:tests.title')}
            action={
              (app.testProgress?.activeNoShowCount ?? app.testProgress?.noShowCount ?? 0) > 0 ? (
                <span className="rounded-full bg-status-warning-bg px-3 py-1 text-xs font-bold text-status-warning-fg">
                  {t('services:tests.noShowCountBadge', {
                    count: app.testProgress?.activeNoShowCount ?? app.testProgress?.noShowCount,
                  })}
                </span>
              ) : null
            }
          />
          <CardBody className="divide-y divide-border-subtle">
            {app.testProgress.requiredTests.map((step) => {
              const tt = step.testType;
              const openAppt = step.openAppointment;
              const isActionableApp = app.status === 'in_progress';
              const badgeStatus =
                step.status === 'passed'
                  ? 'pass'
                  : step.status === 'failed_needs_retake'
                  ? 'fail'
                  : step.status === 'no_show_rebook'
                  ? 'no_show'
                  : step.status === 'locked'
                  ? 'inactive'
                  : step.status;

              return (
                <div
                  key={tt.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface-subtle text-xs font-bold text-fg-secondary">
                        {tt.sequence}
                      </span>
                      <span className="font-semibold text-fg">
                        {pickLocalized(tt.title, language)}
                      </span>
                      <StatusBadge
                        status={badgeStatus}
                        label={t(`services:tests.statuses.${step.status}`)}
                      />
                    </div>
                    <p className="text-xs text-fg-muted">
                      {t('services:catalog.feeLabel')}: <MoneyDisplay piasters={tt.feePiasters} />
                      {step.attemptsCount > 0
                        ? ` · ${t('services:tests.attemptCount', { count: step.attemptsCount })}`
                        : ''}
                    </p>
                    {step.status === 'no_show_rebook' && isActionableApp ? (
                      <p
                        className={`text-xs font-semibold ${
                          step.rebookRequiresFee
                            ? 'text-status-warning-fg'
                            : 'text-status-success-fg'
                        }`}
                      >
                        {step.rebookRequiresFee
                          ? t('services:tests.noShowStrike2Hint')
                          : t('services:tests.noShowStrike1Hint')}
                      </p>
                    ) : null}
                    {openAppt ? (
                      <div className="space-y-0.5">
                        <p className="text-xs text-fg-secondary">
                          #{openAppt.appointmentNumber} ·{' '}
                          {formatCairoDateTime(openAppt.appointmentDate, language)}
                          {openAppt.slot?.location
                            ? ` · ${formatSlotLocation(openAppt.slot.location, language)}`
                            : ''}
                        </p>
                        {openAppt.isCashAtUnit ? (
                          <p className="text-xs font-medium text-brand">
                            {t('services:tests.cashAtUnitHint')}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {step.latestTest ? (
                      <p className="text-xs text-fg-secondary">
                        {t('services:tests.latestTest', { number: step.latestTest.testNumber })}
                        {step.latestTest.score !== null
                          ? ` · ${t('services:tests.scoreLabel', { score: step.latestTest.score })}`
                          : ''}
                        {step.latestTest.notes ? ` · ${step.latestTest.notes}` : ''}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {step.status === 'passed' ? (
                      <CheckCircle2 className="h-5 w-5 text-status-success-fg" />
                    ) : step.status === 'locked' ? (
                      <Lock className="h-4 w-4 text-fg-muted" />
                    ) : step.status === 'pending_payment' && openAppt?.paymentId ? (
                      <Link to={`/portal/payments/${openAppt.paymentId}/checkout`}>
                        <Button size="sm">
                          <CreditCard className="h-4 w-4" />
                          {t('services:myApps.payNow')}
                        </Button>
                      </Link>
                    ) : step.status === 'pending_payment' && openAppt?.isCashAtUnit ? (
                      <span className="rounded-lg border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs font-medium text-fg-secondary">
                        {t('services:tests.cashAtUnitBadge')}
                      </span>
                    ) : isActionableApp && step.status === 'no_show_rebook' ? (
                      step.canCitizenSelfBook ? (
                        <Button
                          size="sm"
                          variant={step.rebookRequiresFee ? 'primary' : 'secondary'}
                          onClick={() =>
                            setSlotModalConfig({
                              mode: step.rebookRequiresFee ? 'rebook_paid' : 'rebook_free',
                              testType: tt,
                            })
                          }
                        >
                          <RotateCcw className="h-4 w-4" />
                          {step.rebookRequiresFee
                            ? t('services:tests.rebookPaidBtn')
                            : t('services:tests.rebookFreeBtn')}
                        </Button>
                      ) : (
                        <span className="rounded-lg border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs text-fg-secondary">
                          {t('services:tests.awaitingSlotAssignment')}
                        </span>
                      )
                    ) : isActionableApp && step.status === 'pending_booking' ? (
                      step.canCitizenSelfBook ? (
                        <Button
                          size="sm"
                          onClick={() => setSlotModalConfig({ mode: 'book', testType: tt })}
                        >
                          <CalendarClock className="h-4 w-4" />
                          {t('services:tests.bookSlotBtn')}
                        </Button>
                      ) : (
                        <span className="rounded-lg border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs text-fg-secondary">
                          {t('services:tests.awaitingSlotAssignment')}
                        </span>
                      )
                    ) : isActionableApp && step.status === 'failed_needs_retake' && step.latestTest ? (
                      step.canCitizenSelfBook ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setSlotModalConfig({
                              mode: 'retake',
                              testType: tt,
                              failedTestId: step.latestTest.id,
                            })
                          }
                        >
                          <RefreshCw className="h-4 w-4" />
                          {t('services:tests.bookRetakeBtn')}
                        </Button>
                      ) : (
                        <span className="rounded-lg border border-border-subtle bg-surface-subtle px-3 py-1.5 text-xs text-fg-secondary">
                          {t('services:tests.staffOnlyBooking')}
                        </span>
                      )
                    ) : null}
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      {/* Timeline + Payments */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('services:details.timelineTitle')} />
          <CardBody>
            <ol className="space-y-4 border-s-2 border-border-subtle ps-4">
              {(app.statusHistory || []).map((entry, idx) => (
                <li key={idx} className="space-y-0.5">
                  <StatusBadge status={entry.to} label={t(`services:statuses.${entry.to}`)} />
                  <p className="text-xs text-fg-muted">
                    {formatCairoDateTime(entry.at, language)}
                  </p>
                  {entry.reason ? (
                    <p className="text-xs text-fg-secondary">{formatTimelineReason(entry.reason)}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('services:details.paymentsTitle')} />
          <CardBody className="divide-y divide-border-subtle">
            {(app.payments || []).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p dir="ltr" className="text-start font-mono-code text-sm font-semibold">
                    #{p.paymentNumber}
                  </p>
                  <p className="text-xs text-fg-muted">
                    <MoneyDisplay piasters={p.amountPiasters} /> ·{' '}
                    {t(`services:paymentMethods.${p.method}`)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={p.status}
                    label={t(`services:paymentStatuses.${p.status}`)}
                  />
                  <Link to={`/portal/payments/${p.id}/checkout`}>
                    <Button size="sm" variant="secondary">
                      {p.status === 'pending'
                        ? t('services:payments.checkout')
                        : t('services:payments.viewReceipt')}
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      {/* Attached Documents */}
      <Card>
        <CardHeader title={t('services:details.documentsTitle')} />
        <CardBody className="divide-y divide-border-subtle">
          {(app.documents || []).map((doc) => (
            <div
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-brand" />
                <div>
                  <p className="text-sm font-medium">{t(`documents.types.${doc.type}`)}</p>
                  <p className="text-xs text-fg-muted">{doc.file?.originalName}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={doc.status} label={t(`status.${doc.status}`)} />
                <DocumentActions file={doc.file} title={t(`documents.types.${doc.type}`)} />
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      {cancelOpen ? (
        <Modal
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          title={t('services:details.cancelApp')}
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
              <Button variant="secondary" onClick={() => setCancelOpen(false)}>
                {t('actions.back')}
              </Button>
              <Button
                variant="destructive"
                loading={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                {t('services:details.confirmCancel')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {slotModalConfig ? (
        <SlotPickerModal
          open={Boolean(slotModalConfig)}
          onOpenChange={(open) => {
            if (!open) setSlotModalConfig(null);
          }}
          mode={slotModalConfig.mode}
          applicationId={id}
          failedTestId={slotModalConfig.failedTestId || null}
          testType={slotModalConfig.testType}
        />
      ) : null}
    </div>
  );
}
