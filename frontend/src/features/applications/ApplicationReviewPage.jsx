import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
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
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { formatSlotLocation, pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { IssuanceChecklistPanel } from '../licensing/IssuanceChecklistPanel.jsx';
import { StaffBookTestModal } from '../testing/StaffBookTestModal.jsx';

export function ApplicationReviewPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canReviewApp = hasPermission(PERMISSIONS.APPLICATIONS_REVIEW);
  const canCancelApp = hasPermission(PERMISSIONS.APPLICATIONS_CANCEL);
  const canCollectCash = hasPermission(PERMISSIONS.PAYMENTS_COLLECT_CASH);
  const canReviewDocs = hasPermission(PERMISSIONS.DOCUMENTS_REVIEW);
  const canVerifyIdentity = hasPermission(PERMISSIONS.PEOPLE_UPDATE_IDENTITY);
  const canManageAppts = hasPermission(PERMISSIONS.APPOINTMENTS_MANAGE);

  const [rejectAppOpen, setRejectAppOpen] = useState(false);
  const [rejectAppReason, setRejectAppReason] = useState('');
  const [cancelAppOpen, setCancelAppOpen] = useState(false);
  const [cancelAppReason, setCancelAppReason] = useState('');
  const [rejectingDocId, setRejectingDocId] = useState(null);
  const [rejectDocReason, setRejectDocReason] = useState('');
  const [staffBookConfig, setStaffBookConfig] = useState(null);
  const [rescheduleConfig, setRescheduleConfig] = useState(null);
  const [rescheduleSlotId, setRescheduleSlotId] = useState('');
  const [rescheduleCustomDate, setRescheduleCustomDate] = useState('');
  const [rescheduleCollectCash, setRescheduleCollectCash] = useState(false);

  const invalidateDetail = () => {
    queryClient.invalidateQueries({ queryKey: ['applications'] });
    queryClient.invalidateQueries({ queryKey: ['test-slots'] });
    queryClient.invalidateQueries({ queryKey: ['appointments'] });
  };

  const appQuery = useQuery({
    queryKey: ['applications', 'admin', 'detail', id],
    queryFn: () => apiRequest(API_ENDPOINTS.APPLICATION_BY_ID(id)),
  });

  const rescheduleSlotsQuery = useQuery({
    queryKey: ['test-slots', 'reschedule', rescheduleConfig?.testType?.code],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.TEST_SLOTS}?testTypeCode=${encodeURIComponent(
          rescheduleConfig.testType.code
        )}&activeOnly=true`
      ),
    enabled: Boolean(rescheduleConfig?.testType?.code),
  });

  const cancelApptMutation = useMutation({
    mutationFn: (appointmentId) =>
      apiRequest(API_ENDPOINTS.TEST_APPOINTMENT_CANCEL(appointmentId), {
        method: 'POST',
        body: { reason: 'Cancelled at service counter' },
      }),
    onSuccess: invalidateDetail,
  });

  const rescheduleApptMutation = useMutation({
    mutationFn: ({ appointmentId, slotId, appointmentDate, collectCashNow }) =>
      apiRequest(API_ENDPOINTS.TEST_APPOINTMENT_RESCHEDULE(appointmentId), {
        method: 'PATCH',
        body: {
          slotId: slotId || undefined,
          appointmentDate: appointmentDate || undefined,
          collectCashNow: Boolean(collectCashNow),
        },
      }),
    onSuccess: () => {
      setRescheduleConfig(null);
      setRescheduleSlotId('');
      setRescheduleCustomDate('');
      invalidateDetail();
    },
  });

  const collectCashMutation = useMutation({
    mutationFn: (payload = { purpose: 'application_fee' }) =>
      apiRequest(API_ENDPOINTS.PAYMENTS_CASH, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { applicationId: id, ...payload },
      }),
    onSuccess: invalidateDetail,
  });

  const approveMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.APPLICATION_APPROVE(id), { method: 'POST' }),
    onSuccess: invalidateDetail,
  });

  const rejectMutation = useMutation({
    mutationFn: (reason) =>
      apiRequest(API_ENDPOINTS.APPLICATION_REJECT(id), {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      setRejectAppOpen(false);
      setRejectAppReason('');
      invalidateDetail();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (reason) =>
      apiRequest(API_ENDPOINTS.APPLICATION_CANCEL(id), {
        method: 'POST',
        body: { reason: reason || undefined },
      }),
    onSuccess: () => {
      setCancelAppOpen(false);
      setCancelAppReason('');
      invalidateDetail();
    },
  });

  const verifyIdentityMutation = useMutation({
    mutationFn: (personId) =>
      apiRequest(API_ENDPOINTS.PERSON_VERIFY_IDENTITY(personId), {
        method: 'POST',
        body: { notes: 'Verified during application review' },
      }),
    onSuccess: invalidateDetail,
  });

  const acceptDocMutation = useMutation({
    mutationFn: (docId) =>
      apiRequest(API_ENDPOINTS.DOCUMENT_ACCEPT(docId), { method: 'POST' }),
    onSuccess: invalidateDetail,
  });

  const rejectDocMutation = useMutation({
    mutationFn: ({ docId, reason }) =>
      apiRequest(API_ENDPOINTS.DOCUMENT_REJECT(docId), {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      setRejectingDocId(null);
      setRejectDocReason('');
      invalidateDetail();
    },
  });

  if (appQuery.isLoading) {
    return <Skeleton className="h-80 w-full" />;
  }

  if (appQuery.isError) {
    return <ErrorState error={appQuery.error} onRetry={appQuery.refetch} />;
  }

  const app = appQuery.data.data;
  const activeActionError =
    collectCashMutation.error ||
    approveMutation.error ||
    rejectMutation.error ||
    cancelMutation.error ||
    verifyIdentityMutation.error ||
    acceptDocMutation.error ||
    cancelApptMutation.error;

  const canCancel = (app.status === 'pending_payment' || app.status === 'submitted') && canCancelApp;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/admin/applications"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:-scale-x-100" />
            {t('actions.back')}
          </Link>
          <h1 className="text-2xl font-bold text-fg">
            {t('admin:applications.reviewTitle', { number: app.applicationNumber })}
          </h1>
          <p className="mt-1 text-sm text-fg-secondary">
            {pickLocalized(app.applicationType?.title, language)}
            {app.licenseClass ? ` — ${pickLocalized(app.licenseClass.name, language)}` : ''} ·{' '}
            {t(`services:channels.${app.channel}`)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={app.status} label={t(`services:statuses.${app.status}`)} />

          {app.status === 'pending_payment' && canCollectCash ? (
            <Button
              size="sm"
              loading={collectCashMutation.isPending}
              onClick={() => collectCashMutation.mutate({ purpose: 'application_fee' })}
            >
              <Banknote className="h-4 w-4" />
              {t('admin:applications.collectCashBtn')}
            </Button>
          ) : null}

          {app.status === 'submitted' && canReviewApp ? (
            <>
              <Button
                size="sm"
                loading={approveMutation.isPending}
                onClick={() => approveMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4" />
                {t('admin:applications.approveBtn')}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setRejectAppOpen(true)}
              >
                <XCircle className="h-4 w-4" />
                {t('admin:applications.rejectBtn')}
              </Button>
            </>
          ) : null}

          {canCancel ? (
            <Button size="sm" variant="secondary" onClick={() => setCancelAppOpen(true)}>
              {t('services:details.cancelApp')}
            </Button>
          ) : null}
        </div>
      </div>

      {activeActionError ? (
        <Alert tone="danger">{t(`errors:${activeActionError.code}`)}</Alert>
      ) : null}

      {app.status === 'rejected' && app.rejectionReason ? (
        <Alert tone="danger" title={t('services:details.nextActionRejected')}>
          {app.rejectionReason}
        </Alert>
      ) : null}

      {app.status === 'cancelled' && app.cancellationReason ? (
        <Alert tone="warning">
          {app.cancellationReason === 'AUTO_CANCELLED_NO_SHOW_LIMIT'
            ? t('services:details.cancelledNoShowLimit')
            : app.cancellationReason}
        </Alert>
      ) : null}

      {/* Applicant Details */}
      {app.applicant ? (
        <Card>
          <CardHeader
            title={t('admin:applications.applicantSection')}
            action={
              <Link to={`/admin/people/${app.applicant.id}`}>
                <Button size="sm" variant="ghost">
                  <ExternalLink className="h-4 w-4" />
                  {t('admin:people.viewDetails')}
                </Button>
              </Link>
            }
          />
          <CardBody className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-fg">{app.applicant.fullName}</p>
              <p dir="ltr" className="text-xs font-mono-code text-fg-muted text-start">
                #{app.applicant.personNumber} · {app.applicant.nationalId} · {app.applicant.phone}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {app.identityVerification?.status === 'verified' ? (
                <StatusBadge
                  status="verified"
                  label={t('admin:people.identityVerifiedBadge')}
                />
              ) : (
                <>
                  <StatusBadge status="unverified" label={t('status.unverified')} />
                  {canVerifyIdentity ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={verifyIdentityMutation.isPending}
                      onClick={() => verifyIdentityMutation.mutate(app.applicant.id)}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      {t('admin:people.verifyIdentity')}
                    </Button>
                  ) : null}
                </>
              )}
            </div>
          </CardBody>
        </Card>
      ) : null}

      {/* Documents */}
      <Card>
        <CardHeader title={t('services:details.documentsTitle')} />
        <CardBody className="divide-y divide-border-subtle">
          {(app.documents || []).length === 0 ? (
            <p className="text-sm text-fg-muted">—</p>
          ) : (
            (app.documents || []).map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-brand" />
                  <div>
                    <p className="text-sm font-medium">{t(`documents.types.${doc.type}`)}</p>
                    <p className="text-xs text-fg-muted">{doc.file?.originalName}</p>
                    {doc.rejectionReason ? (
                      <p className="text-xs text-status-danger-fg">{doc.rejectionReason}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={doc.status} label={t(`status.${doc.status}`)} />
                  <DocumentActions file={doc.file} title={t(`documents.types.${doc.type}`)} />
                  {canReviewDocs && doc.status === 'pending_review' ? (
                    <>
                      <Button
                        size="sm"
                        loading={acceptDocMutation.isPending}
                        onClick={() => acceptDocMutation.mutate(doc.id)}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t('admin:people.acceptDoc')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setRejectingDocId(doc.id);
                          setRejectDocReason('');
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        {t('admin:people.rejectDoc')}
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardBody>
      </Card>

      {/* Required Tests & Sequential Progress */}
      {(app.testProgress?.requiredTests || []).length > 0 && app.status !== 'pending_payment' && app.status !== 'submitted' ? (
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
              const isCounterCashStep =
                !step.canCitizenSelfBook || Boolean(openAppt?.isCashAtUnit);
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
                        status={
                          step.status === 'passed'
                            ? 'pass'
                            : step.status === 'failed_needs_retake'
                            ? 'fail'
                            : step.status === 'no_show_rebook'
                            ? 'no_show'
                            : step.status === 'locked'
                            ? 'inactive'
                            : step.status
                        }
                        label={t(`services:tests.statuses.${step.status}`)}
                      />
                    </div>
                    <p className="text-xs text-fg-muted">
                      {t('services:catalog.feeLabel')}: <MoneyDisplay piasters={tt.feePiasters} />
                      {step.attemptsCount > 0
                        ? ` · ${t('services:tests.attemptCount', { count: step.attemptsCount })}`
                        : ''}
                    </p>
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
                    ) : openAppt && isCounterCashStep ? (
                      <>
                        {step.status === 'pending_payment' && canCollectCash ? (
                          <Button
                            size="sm"
                            loading={collectCashMutation.isPending}
                            onClick={() =>
                              collectCashMutation.mutate({
                                purpose: 'test_fee',
                                appointmentId: openAppt.id,
                              })
                            }
                          >
                            <Banknote className="h-4 w-4" />
                            {t('admin:applications.collectTestFeeBtn')}
                          </Button>
                        ) : null}
                        {canManageAppts ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setRescheduleConfig({
                                  appointment: openAppt,
                                  testType: tt,
                                });
                                setRescheduleSlotId('');
                                setRescheduleCustomDate('');
                                setRescheduleCollectCash(
                                  step.status === 'pending_payment' && canCollectCash
                                );
                              }}
                            >
                              <CalendarClock className="h-4 w-4" />
                              {step.status === 'pending_payment' && canCollectCash
                                ? t('admin:applications.rescheduleAndPayBtn')
                                : t('services:appointments.rescheduleBtn')}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              loading={cancelApptMutation.isPending}
                              onClick={() => cancelApptMutation.mutate(openAppt.id)}
                            >
                              <XCircle className="h-4 w-4" />
                              {t('services:appointments.cancelBtn')}
                            </Button>
                          </>
                        ) : null}
                      </>
                    ) : step.status === 'pending_payment' && openAppt && canCollectCash ? (
                      <Button
                        size="sm"
                        loading={collectCashMutation.isPending}
                        onClick={() =>
                          collectCashMutation.mutate({
                            purpose: 'test_fee',
                            appointmentId: openAppt.id,
                          })
                        }
                      >
                        <Banknote className="h-4 w-4" />
                        {t('admin:applications.collectTestFeeBtn')}
                      </Button>
                    ) : app.status === 'in_progress' && step.status === 'no_show_rebook' && canManageAppts ? (
                      <Button
                        size="sm"
                        variant={step.rebookRequiresFee ? 'primary' : 'secondary'}
                        onClick={() =>
                          setStaffBookConfig({
                            mode: step.rebookRequiresFee ? 'rebook_paid' : 'rebook_free',
                            testType: tt,
                          })
                        }
                      >
                        <RotateCcw className="h-4 w-4" />
                        {step.rebookRequiresFee
                          ? t('admin:applications.rebookPaidBtn')
                          : t('admin:applications.rebookFreeBtn')}
                      </Button>
                    ) : app.status === 'in_progress' && step.status === 'pending_booking' && canManageAppts ? (
                      <Button
                        size="sm"
                        onClick={() => setStaffBookConfig({ mode: 'book', testType: tt })}
                      >
                        <CalendarPlus className="h-4 w-4" />
                        {t('admin:applications.bookTestBtn')}
                      </Button>
                    ) : app.status === 'in_progress' && step.status === 'failed_needs_retake' && step.latestTest && canManageAppts ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setStaffBookConfig({
                            mode: 'retake',
                            testType: tt,
                            failedTestNumber: step.latestTest.testNumber,
                          })
                        }
                      >
                        <RefreshCw className="h-4 w-4" />
                        {t('admin:applications.retakeLookupBtn')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      {/* Issuance Checklist & Drawer */}
      {app.issuanceChecklist && app.status !== 'pending_payment' && app.status !== 'submitted' ? (
        <IssuanceChecklistPanel
          applicationId={id}
          applicationType={app.type}
          applicationStatus={app.status}
          checklist={app.issuanceChecklist}
        />
      ) : null}

      {/* Payments & Status Timeline */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('services:details.paymentsTitle')} />
          <CardBody className="divide-y divide-border-subtle">
            {(app.payments || []).length === 0 ? (
              <p className="text-sm text-fg-muted">—</p>
            ) : (
              (app.payments || []).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p dir="ltr" className="text-sm font-semibold font-mono-code text-start">
                      #{p.paymentNumber}
                    </p>
                    <p className="text-xs text-fg-muted">
                      <MoneyDisplay piasters={p.amountPiasters} /> ·{' '}
                      {t(`services:paymentMethods.${p.method}`)}
                    </p>
                  </div>
                  <StatusBadge
                    status={p.status}
                    label={t(`services:paymentStatuses.${p.status}`)}
                  />
                </div>
              ))
            )}
          </CardBody>
        </Card>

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
                    <p className="text-xs text-fg-secondary">
                      {entry.reason === 'AUTO_CANCELLED_NO_SHOW_LIMIT'
                        ? t('services:details.cancelledNoShowLimit')
                        : entry.reason}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>

      {/* Reject Application Modal */}
      {rejectAppOpen ? (
        <Modal
          open={rejectAppOpen}
          onOpenChange={setRejectAppOpen}
          title={t('admin:applications.rejectModalTitle')}
        >
          <div className="space-y-4">
            {rejectMutation.isError ? (
              <Alert tone="danger">{t(`errors:${rejectMutation.error.code}`)}</Alert>
            ) : null}
            <div className="space-y-1.5">
              <label htmlFor="reject-app-reason" className="block text-sm font-medium text-fg">
                {t('admin:applications.rejectReasonLabel')}
              </label>
              <Input
                id="reject-app-reason"
                value={rejectAppReason}
                onChange={(e) => setRejectAppReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejectAppOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={rejectAppReason.trim().length < 5}
                loading={rejectMutation.isPending}
                onClick={() => rejectMutation.mutate(rejectAppReason.trim())}
              >
                {t('admin:applications.rejectBtn')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {/* Cancel Application Modal */}
      {cancelAppOpen ? (
        <Modal
          open={cancelAppOpen}
          onOpenChange={setCancelAppOpen}
          title={t('services:details.cancelApp')}
        >
          <div className="space-y-4">
            <Input
              placeholder={t('services:details.cancelReason')}
              value={cancelAppReason}
              onChange={(e) => setCancelAppReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCancelAppOpen(false)}>
                {t('actions.back')}
              </Button>
              <Button
                variant="destructive"
                loading={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(cancelAppReason.trim())}
              >
                {t('services:details.confirmCancel')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {/* Reject Document Modal */}
      {rejectingDocId ? (
        <Modal
          open={Boolean(rejectingDocId)}
          onOpenChange={(open) => {
            if (!open) setRejectingDocId(null);
          }}
          title={t('admin:people.rejectDoc')}
        >
          <div className="space-y-4">
            {rejectDocMutation.isError ? (
              <Alert tone="danger">{t(`errors:${rejectDocMutation.error.code}`)}</Alert>
            ) : null}
            <Input
              placeholder={t('admin:people.rejectReasonPrompt')}
              value={rejectDocReason}
              onChange={(e) => setRejectDocReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejectingDocId(null)}>
                {t('actions.cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={rejectDocReason.trim().length < 3}
                loading={rejectDocMutation.isPending}
                onClick={() =>
                  rejectDocMutation.mutate({
                    docId: rejectingDocId,
                    reason: rejectDocReason.trim(),
                  })
                }
              >
                {t('admin:people.rejectDoc')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {staffBookConfig ? (
        <StaffBookTestModal
          open={Boolean(staffBookConfig)}
          onOpenChange={(open) => {
            if (!open) setStaffBookConfig(null);
          }}
          mode={staffBookConfig.mode}
          applicationId={id}
          testType={staffBookConfig.testType}
          failedTestNumber={staffBookConfig.failedTestNumber || ''}
        />
      ) : null}

      {rescheduleConfig ? (
        <Modal
          open={Boolean(rescheduleConfig)}
          onOpenChange={(open) => {
            if (!open) setRescheduleConfig(null);
          }}
          title={
            rescheduleConfig.appointment.status === 'pending_payment' && canCollectCash
              ? t('admin:applications.rescheduleAndPayBtn')
              : t('services:appointments.rescheduleTitle', {
                  number: rescheduleConfig.appointment.appointmentNumber,
                })
          }
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3 text-xs text-fg-secondary">
              <div className="font-semibold text-fg">
                {pickLocalized(rescheduleConfig.testType.title, language)} · #
                {rescheduleConfig.appointment.appointmentNumber}
              </div>
              <div className="mt-1">
                {formatCairoDateTime(rescheduleConfig.appointment.appointmentDate, language)}
              </div>
            </div>

            {rescheduleApptMutation.isError ? (
              <Alert tone="danger">{t(`errors:${rescheduleApptMutation.error.code}`)}</Alert>
            ) : null}

            <div className="space-y-2">
              <label className="block text-sm font-medium text-fg">
                {t('admin:applications.orPickSlot')}
              </label>
              {rescheduleSlotsQuery.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pe-1">
                  {(rescheduleSlotsQuery.data?.data || [])
                    .filter(
                      (slot) =>
                        slot.remainingCapacity > 0 &&
                        slot.id !== rescheduleConfig.appointment.slotId &&
                        new Date(slot.endsAt || slot.startsAt).getTime() > Date.now()
                    )
                    .map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => {
                          setRescheduleSlotId(slot.id);
                          setRescheduleCustomDate('');
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border p-3 text-start text-sm transition ${
                          rescheduleSlotId === slot.id
                            ? 'border-brand bg-brand/5 ring-2 ring-brand/20'
                            : 'border-border-subtle hover:bg-surface-subtle'
                        }`}
                      >
                        <div>
                          <div className="font-semibold text-fg">
                            {formatCairoDateTime(slot.startsAt, language)}
                          </div>
                          <div className="text-xs text-fg-secondary">
                            {formatSlotLocation(slot.location, language)}
                          </div>
                        </div>
                        <span className="text-xs font-medium text-fg-muted">
                          {t('services:tests.seatsLeft', { count: slot.remainingCapacity })}
                        </span>
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-fg-secondary">
                {t('admin:applications.customDateTime')}
              </label>
              <Input
                type="datetime-local"
                dir="ltr"
                value={rescheduleCustomDate}
                onChange={(e) => {
                  setRescheduleCustomDate(e.target.value);
                  setRescheduleSlotId('');
                }}
              />
            </div>

            {rescheduleConfig.appointment.status === 'pending_payment' && canCollectCash ? (
              <label className="flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={rescheduleCollectCash}
                  onChange={(e) => setRescheduleCollectCash(e.target.checked)}
                />
                {t('admin:applications.collectTestFeeCashNow')}
              </label>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRescheduleConfig(null)}>
                {t('actions.cancel')}
              </Button>
              <Button
                disabled={!rescheduleSlotId && !rescheduleCustomDate}
                loading={rescheduleApptMutation.isPending}
                onClick={() =>
                  rescheduleApptMutation.mutate({
                    appointmentId: rescheduleConfig.appointment.id,
                    slotId: rescheduleSlotId || undefined,
                    appointmentDate: rescheduleCustomDate
                      ? new Date(rescheduleCustomDate).toISOString()
                      : undefined,
                    collectCashNow: rescheduleCollectCash,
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
