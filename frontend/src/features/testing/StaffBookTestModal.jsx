import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

function defaultNowLocal() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function StaffBookTestModal({
  open,
  onOpenChange,
  mode = 'book',
  applicationId,
  testType,
  failedTestNumber = '',
}) {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCollectCash = hasPermission(PERMISSIONS.PAYMENTS_COLLECT_CASH);

  const [slotId, setSlotId] = useState('');
  const [customDateTime, setCustomDateTime] = useState(defaultNowLocal);
  const [testNumberInput, setTestNumberInput] = useState(String(failedTestNumber || ''));
  const [collectCashNow, setCollectCashNow] = useState(canCollectCash);

  const slotsQuery = useQuery({
    queryKey: ['test-slots', 'staff', testType?.id],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.TEST_SLOTS}?activeOnly=true&testTypeId=${encodeURIComponent(testType.id)}`
      ),
    enabled: Boolean(open && testType?.id),
  });

  const bookMutation = useMutation({
    mutationFn: () => {
      const timePayload = slotId
        ? { slotId }
        : { appointmentDate: new Date(customDateTime).toISOString() };

      if (mode === 'retake') {
        return apiRequest(API_ENDPOINTS.TEST_APPOINTMENT_RETAKE, {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() },
          body: {
            previousTestNumber: Number(testNumberInput),
            ...timePayload,
            collectCashNow: canCollectCash ? collectCashNow : false,
          },
        });
      }

      return apiRequest(API_ENDPOINTS.TEST_APPOINTMENTS, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: {
          applicationId,
          testTypeId: testType.id,
          ...timePayload,
          collectCashNow: canCollectCash ? collectCashNow : false,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['test-slots'] });
      queryClient.invalidateQueries({ queryKey: ['tests'] });
      onOpenChange(false);
    },
  });

  const slots = (slotsQuery.data?.data || []).filter((s) => s.remainingCapacity > 0);
  const isFreeRebook = mode === 'rebook_free';
  const title =
    mode === 'retake'
      ? t('admin:applications.retakeLookupBtn')
      : isFreeRebook || mode === 'rebook_paid'
      ? t('services:tests.rebookModalTitle')
      : t('admin:applications.staffBookTitle');

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} maxWidth="max-w-lg">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          bookMutation.mutate();
        }}
      >
        {testType ? (
          <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-subtle p-3 text-sm">
            <span className="font-semibold text-fg">{pickLocalized(testType.title, language)}</span>
            {isFreeRebook ? (
              <span className="rounded-full bg-status-success-bg px-2.5 py-0.5 text-xs font-bold text-status-success-fg">
                {t('services:tests.freeRebookBadge')}
              </span>
            ) : (
              <span className="font-bold text-brand">
                <MoneyDisplay piasters={testType.feePiasters} />
              </span>
            )}
          </div>
        ) : null}

        {bookMutation.isError ? (
          <Alert tone="danger">{t(`errors:${bookMutation.error.code}`)}</Alert>
        ) : null}

        {mode === 'retake' ? (
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-fg">
              {t('admin:applications.testNumberInput')}
            </label>
            <Input
              dir="ltr"
              className="text-start font-mono-code"
              value={testNumberInput}
              onChange={(e) => setTestNumberInput(e.target.value.replace(/\D/g, ''))}
              required
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-fg">
            {t('admin:applications.orPickSlot')}
          </label>
          <Select value={slotId} onChange={(e) => setSlotId(e.target.value)}>
            <option value="">{t('admin:applications.customDateTime')}</option>
            {slots.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {formatCairoDateTime(slot.startsAt, language)} — {slot.location} (
                {slot.remainingCapacity})
              </option>
            ))}
          </Select>
        </div>

        {!slotId ? (
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-fg">
              {t('admin:applications.customDateTime')}
            </label>
            <Input
              type="datetime-local"
              dir="ltr"
              value={customDateTime}
              onChange={(e) => setCustomDateTime(e.target.value)}
              required
            />
          </div>
        ) : null}

        {canCollectCash && !isFreeRebook ? (
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border-strong text-brand"
              checked={collectCashNow}
              onChange={(e) => setCollectCashNow(e.target.checked)}
            />
            <span>{t('admin:applications.collectCashNow')}</span>
          </label>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            disabled={mode === 'retake' && !testNumberInput}
            loading={bookMutation.isPending}
          >
            {t('actions.confirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
