import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Banknote, CheckCircle2, Globe, IdCard, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function IssuanceChecklistPanel({
  applicationId,
  applicationType,
  applicationStatus,
  checklist,
  onIssued,
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canCollectCash = hasPermission(PERMISSIONS.PAYMENTS_COLLECT_CASH);
  const canExecuteAction =
    (applicationType === 'NEW_LOCAL_LICENSE' && hasPermission(PERMISSIONS.LICENSES_ISSUE)) ||
    (applicationType === 'RENEW_LICENSE' && hasPermission(PERMISSIONS.LICENSES_RENEW)) ||
    ((applicationType === 'REPLACE_LOST_LICENSE' ||
      applicationType === 'REPLACE_DAMAGED_LICENSE') &&
      hasPermission(PERMISSIONS.LICENSES_REPLACE)) ||
    (applicationType === 'RELEASE_DETAINED_LICENSE' &&
      hasPermission(PERMISSIONS.DETENTIONS_RELEASE)) ||
    (applicationType === 'NEW_INTERNATIONAL_LICENSE' &&
      hasPermission(PERMISSIONS.INTERNATIONAL_LICENSES_ISSUE));

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [oldLicenseSurrendered, setOldLicenseSurrendered] = useState(false);

  const collectClassFeeMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.PAYMENTS_CASH, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { applicationId, purpose: 'license_fee' },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const executeFinalActionMutation = useMutation({
    mutationFn: () => {
      if (applicationType === 'RENEW_LICENSE') {
        return apiRequest(API_ENDPOINTS.LICENSES_RENEW, {
          method: 'POST',
          body: { applicationId, oldLicenseSurrendered, notes: notes.trim() || undefined },
        });
      }
      if (
        applicationType === 'REPLACE_LOST_LICENSE' ||
        applicationType === 'REPLACE_DAMAGED_LICENSE'
      ) {
        return apiRequest(API_ENDPOINTS.LICENSES_REPLACE, {
          method: 'POST',
          body: {
            applicationId,
            oldLicenseSurrendered:
              applicationType === 'REPLACE_DAMAGED_LICENSE' ? oldLicenseSurrendered : false,
            notes: notes.trim() || undefined,
          },
        });
      }
      if (applicationType === 'RELEASE_DETAINED_LICENSE') {
        return apiRequest(API_ENDPOINTS.DETENTIONS_RELEASE, {
          method: 'POST',
          body: { applicationId },
        });
      }
      if (applicationType === 'NEW_INTERNATIONAL_LICENSE') {
        return apiRequest(API_ENDPOINTS.INTERNATIONAL_LICENSES_ISSUE, {
          method: 'POST',
          body: { applicationId, notes: notes.trim() || undefined },
        });
      }
      return apiRequest(API_ENDPOINTS.LICENSES_ISSUE, {
        method: 'POST',
        body: { applicationId, notes: notes.trim() || undefined },
      });
    },
    onSuccess: (res) => {
      setDrawerOpen(false);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['licenses'] });
      queryClient.invalidateQueries({ queryKey: ['detentions'] });
      queryClient.invalidateQueries({ queryKey: ['international-licenses'] });
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      onIssued?.(res.data);
    },
  });

  if (!checklist) return null;

  const entries = Object.entries(checklist.checks || {});
  const needsClassFee =
    applicationType === 'NEW_LOCAL_LICENSE' || applicationType === 'RENEW_LICENSE';
  const isDirectRelease = applicationType === 'RELEASE_DETAINED_LICENSE';
  const isInternational = applicationType === 'NEW_INTERNATIONAL_LICENSE';

  const actionButtonLabel = isDirectRelease
    ? t('admin:issuance.releaseDetentionBtn')
    : isInternational
    ? t('admin:issuance.issueInternationalBtn')
    : applicationType === 'NEW_LOCAL_LICENSE'
    ? t('admin:issuance.issueLicenseBtn')
    : t('admin:issuance.renewOrReplaceBtn');

  return (
    <Card>
      <CardHeader
        title={t('admin:issuance.panelTitle')}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {applicationStatus === 'ready_for_issuance' &&
            needsClassFee &&
            !checklist.checks?.classFeePaid &&
            canCollectCash ? (
              <Button
                size="sm"
                variant="secondary"
                loading={collectClassFeeMutation.isPending}
                onClick={() => collectClassFeeMutation.mutate()}
              >
                <Banknote className="h-4 w-4" />
                {t('admin:issuance.collectClassFeeBtn')} (
                <MoneyDisplay piasters={checklist.classFeePiasters ?? 0} />)
              </Button>
            ) : null}

            {canExecuteAction && applicationStatus === 'ready_for_issuance' ? (
              <Button
                size="sm"
                disabled={!checklist.ready}
                onClick={() => {
                  setNotes(checklist.suggestedNotes || '');
                  setOldLicenseSurrendered(false);
                  executeFinalActionMutation.reset();
                  setDrawerOpen(true);
                }}
              >
                {isDirectRelease ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : isInternational ? (
                  <Globe className="h-4 w-4" />
                ) : (
                  <IdCard className="h-4 w-4" />
                )}
                {actionButtonLabel}
              </Button>
            ) : null}
          </div>
        }
      />
      <CardBody className="space-y-4">
        {collectClassFeeMutation.isError ? (
          <Alert tone="danger">{t(`errors:${collectClassFeeMutation.error.code}`)}</Alert>
        ) : null}

        <Alert tone={checklist.ready ? 'success' : 'warning'}>
          {checklist.ready ? t('admin:issuance.readyBanner') : t('admin:issuance.notReadyBanner')}
        </Alert>

        <ul className="grid gap-2.5 sm:grid-cols-2">
          {entries.map(([key, passed]) => (
            <li
              key={key}
              className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-2 text-xs"
            >
              {passed ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success-fg" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-status-danger-fg" />
              )}
              <span className={passed ? 'text-fg' : 'font-medium text-status-danger-fg'}>
                {t(`admin:issuance.checks.${key}`)}
              </span>
            </li>
          ))}
        </ul>
      </CardBody>

      {drawerOpen ? (
        <Modal
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title={actionButtonLabel}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              executeFinalActionMutation.mutate();
            }}
          >
            {executeFinalActionMutation.isError ? (
              <Alert tone="danger">{t(`errors:${executeFinalActionMutation.error.code}`)}</Alert>
            ) : null}

            {checklist.requiresOldLicenseSurrender ? (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-status-warning-fg/30 bg-status-warning-bg/30 p-3 text-sm font-medium text-fg">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-border-strong text-brand"
                  checked={oldLicenseSurrendered}
                  onChange={(e) => setOldLicenseSurrendered(e.target.checked)}
                />
                <span>{t('admin:issuance.oldLicenseSurrenderedLabel')}</span>
              </label>
            ) : null}

            {!isDirectRelease ? (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">
                  {t('admin:issuance.licenseNotesLabel')}
                </label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={checklist.requiresOldLicenseSurrender && !oldLicenseSurrendered}
                loading={executeFinalActionMutation.isPending}
              >
                {t('actions.confirm')}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </Card>
  );
}
