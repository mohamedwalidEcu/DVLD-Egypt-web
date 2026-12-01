import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { useAuthStore } from '../../stores/auth.store.js';

export function DetentionsManagementPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.DETENTIONS_CREATE);

  const prefillLicNo = searchParams.get('licenseNumber') || '';
  const [releasedFilter, setReleasedFilter] = useState('');
  const [licenseSearch, setLicenseSearch] = useState('');

  const [detainOpen, setDetainOpen] = useState(Boolean(prefillLicNo));
  const [licenseNumber, setLicenseNumber] = useState(prefillLicNo);
  const [fineEgp, setFineEgp] = useState('500');
  const [reasonCode, setReasonCode] = useState('traffic_violation');
  const [reason, setReason] = useState('');

  const queryParams = new URLSearchParams();
  if (releasedFilter) queryParams.set('isReleased', releasedFilter);
  if (licenseSearch.trim()) queryParams.set('licenseNumber', licenseSearch.trim());

  const detentionsQuery = useQuery({
    queryKey: ['detentions', 'admin', { releasedFilter, licenseSearch }],
    queryFn: () => apiRequest(`${API_ENDPOINTS.DETENTIONS}?${queryParams.toString()}`),
  });

  const detainMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.DETENTIONS, {
        method: 'POST',
        body: {
          licenseNumber: Number(licenseNumber),
          fineFeesPiasters: Math.round(Number(fineEgp) * 100),
          reasonCode,
          reason: reason.trim(),
        },
      }),
    onSuccess: () => {
      setDetainOpen(false);
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['detentions'] });
      queryClient.invalidateQueries({ queryKey: ['licenses'] });
    },
  });

  const items = detentionsQuery.data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:detentions.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:detentions.subtitle')}</p>
        </div>
        {canCreate ? (
          <Button
            variant="destructive"
            onClick={() => {
              detainMutation.reset();
              setDetainOpen(true);
            }}
          >
            <Lock className="h-4 w-4" />
            {t('admin:detentions.detainBtn')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 max-w-xl">
            <Input
              dir="ltr"
              className="text-start"
              placeholder={t('admin:licenses.searchNumber')}
              value={licenseSearch}
              onChange={(e) => setLicenseSearch(e.target.value.replace(/\D/g, ''))}
            />
            <Select value={releasedFilter} onChange={(e) => setReleasedFilter(e.target.value)}>
              <option value="">{t('admin:detentions.filterAll')}</option>
              <option value="false">{t('admin:detentions.filterDetained')}</option>
              <option value="true">{t('admin:detentions.filterReleased')}</option>
            </Select>
          </div>

          {detentionsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : detentionsQuery.isError ? (
            <ErrorState error={detentionsQuery.error} onRetry={detentionsQuery.refetch} />
          ) : items.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('admin:detentions.detentionNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('services:licenses.licenseNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:detentions.fineColumn')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:detentions.reasonCodeLabel')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.date')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {items.map((det) => (
                    <tr key={det.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        #{det.detentionNumber}
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code">
                        #{det.licenseNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{det.holder?.fullName || '—'}</div>
                        <div className="text-xs text-fg-muted">{det.holder?.nationalId}</div>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        <MoneyDisplay piasters={det.fineFeesPiasters} />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium">
                          {t(`admin:detentions.reasonCodes.${det.reasonCode}`)}
                        </div>
                        <div className="text-fg-muted">{det.reason}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-fg-muted">
                        {formatCairoDateTime(det.detainDate, language)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge
                            status={det.isReleased ? 'active' : 'detained'}
                            label={
                              det.isReleased
                                ? t('admin:detentions.statusReleased')
                                : t('admin:detentions.statusDetained')
                            }
                          />
                          {det.releaseApplicationId ? (
                            <Link
                              to={`/admin/applications/${det.releaseApplicationId}`}
                              className="text-xs text-brand hover:underline"
                            >
                              {t('services:myApps.viewDetails')}
                            </Link>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {detainOpen ? (
        <Modal
          open={detainOpen}
          onOpenChange={setDetainOpen}
          title={t('admin:detentions.modalTitle')}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              detainMutation.mutate();
            }}
          >
            {detainMutation.isError ? (
              <Alert tone="danger">{t(`errors:${detainMutation.error.code}`)}</Alert>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">
                  {t('admin:detentions.licenseNumberLabel')}
                </label>
                <Input
                  dir="ltr"
                  className="text-start font-mono-code"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">
                  {t('admin:detentions.fineEgpLabel')}
                </label>
                <Input
                  type="number"
                  min={1}
                  dir="ltr"
                  className="text-start"
                  value={fineEgp}
                  onChange={(e) => setFineEgp(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-fg">
                {t('admin:detentions.reasonCodeLabel')}
              </label>
              <Select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
                {['traffic_violation', 'court_order', 'medical_hold', 'administrative', 'other'].map(
                  (rc) => (
                    <option key={rc} value={rc}>
                      {t(`admin:detentions.reasonCodes.${rc}`)}
                    </option>
                  )
                )}
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-fg">
                {t('admin:detentions.reasonLabel')}
              </label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setDetainOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={!licenseNumber || Number(fineEgp) <= 0 || reason.trim().length < 5}
                loading={detainMutation.isPending}
              >
                {t('admin:detentions.detainBtn')}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
