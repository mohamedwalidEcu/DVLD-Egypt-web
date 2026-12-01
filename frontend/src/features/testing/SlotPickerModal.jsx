import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, MapPin } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { formatSlotLocation, pickLocalized } from '../../lib/formatters/localizedField.js';

/**
 * Reusable modal allowing citizens to pick an available TestSlot for:
 * - mode="book": Initial test booking (applicationId, testType)
 * - mode="rebook_free": 1st no-show free rebooking (applicationId, testType)
 * - mode="rebook_paid": 2nd no-show paid rebooking (applicationId, testType)
 * - mode="retake": Failed test retake booking (failedTestId, testType)
 * - mode="reschedule": Rescheduling an existing appointment (appointmentId, testType)
 */
export function SlotPickerModal({
  open,
  onOpenChange,
  mode = 'book',
  applicationId = null,
  failedTestId = null,
  appointmentId = null,
  appointmentNumber = null,
  currentSlotId = null,
  testType = null,
}) {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const slotsQuery = useQuery({
    queryKey: ['me', 'available-slots', testType?.id, currentSlotId],
    queryFn: () => {
      const params = new URLSearchParams({ testTypeId: testType.id });
      if (currentSlotId) params.set('excludeSlotId', currentSlotId);
      return apiRequest(`${API_ENDPOINTS.ME_AVAILABLE_SLOTS}?${params.toString()}`);
    },
    enabled: Boolean(open && testType?.id),
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      if (mode === 'reschedule') {
        return apiRequest(API_ENDPOINTS.ME_TEST_APPOINTMENT_RESCHEDULE(appointmentId), {
          method: 'PATCH',
          body: { slotId: selectedSlotId },
        });
      }
      if (mode === 'retake') {
        return apiRequest(API_ENDPOINTS.ME_TEST_APPOINTMENT_RETAKE, {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey },
          body: { failedTestId, slotId: selectedSlotId },
        });
      }
      // Handles 'book', 'rebook_free', and 'rebook_paid'
      return apiRequest(API_ENDPOINTS.ME_TEST_APPOINTMENTS, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: { applicationId, testTypeId: testType.id, slotId: selectedSlotId },
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      onOpenChange(false);
      if (mode !== 'reschedule' && res?.data?.paymentId) {
        navigate(`/portal/payments/${res.data.paymentId}/checkout`);
      }
    },
  });

  const slots = (slotsQuery.data?.data?.slots || []).filter(
    (s) => !currentSlotId || s.id !== currentSlotId
  );
  const selfAllowed = slotsQuery.data?.data?.selfBookingAllowed !== false;
  const minLeadHours = slotsQuery.data?.data?.minLeadHours ?? 0;
  const isFreeRebook = mode === 'rebook_free';
  const isPaidRebook = mode === 'rebook_paid';

  const title =
    mode === 'reschedule'
      ? t('services:appointments.rescheduleTitle', { number: appointmentNumber })
      : isFreeRebook || isPaidRebook
      ? t('services:tests.rebookModalTitle')
      : t('services:tests.slotPickerTitle');

  const confirmLabel =
    mode === 'reschedule'
      ? t('services:appointments.confirmReschedule')
      : isFreeRebook
      ? t('services:tests.confirmFreeRebook')
      : isPaidRebook
      ? t('services:tests.confirmPaidRebook')
      : t('services:tests.confirmBooking');

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title} maxWidth="max-w-xl">
      <div className="space-y-4">
        {testType ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-subtle p-3 text-sm">
            <span className="font-semibold text-fg">{pickLocalized(testType.title, language)}</span>
            {isFreeRebook ? (
              <span className="rounded-full bg-status-success-bg px-2.5 py-0.5 text-xs font-bold text-status-success-fg">
                {t('services:tests.freeRebookBadge')}
              </span>
            ) : mode !== 'reschedule' && testType.feePiasters !== undefined ? (
              <span className="font-bold text-brand">
                <MoneyDisplay piasters={testType.feePiasters} />
              </span>
            ) : null}
          </div>
        ) : null}

        {isFreeRebook ? (
          <Alert tone="success">{t('services:tests.noShowStrike1Hint')}</Alert>
        ) : isPaidRebook ? (
          <Alert tone="warning">{t('services:tests.noShowStrike2Hint')}</Alert>
        ) : mode === 'retake' ? (
          <Alert tone="info">{t('services:tests.retakeFeeNote')}</Alert>
        ) : null}

        {confirmMutation.isError ? (
          <Alert tone="danger">{t(`errors:${confirmMutation.error.code}`)}</Alert>
        ) : null}

        {slotsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : slotsQuery.isError ? (
          <ErrorState error={slotsQuery.error} onRetry={slotsQuery.refetch} />
        ) : !selfAllowed ? (
          <Alert tone="warning">{t('services:tests.staffOnlyBooking')}</Alert>
        ) : slots.length === 0 ? (
          <Alert tone="warning">
            <p>{t('services:tests.noAvailableSlots')}</p>
            {minLeadHours > 0 ? (
              <p className="mt-1 text-xs opacity-90">
                {t('services:tests.minLeadHoursNote', { hours: minLeadHours })}
              </p>
            ) : null}
          </Alert>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pe-1">
            {slots.map((slot) => {
              const selected = selectedSlotId === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setSelectedSlotId(slot.id)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl border p-3 text-start transition-colors ${
                    selected
                      ? 'border-brand bg-status-danger-bg/40'
                      : 'border-border-subtle bg-surface hover:bg-surface-subtle'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-fg">
                      <CalendarClock className="h-4 w-4 text-brand" />
                      <span>{formatCairoDateTime(slot.startsAt, language)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-fg-muted">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{formatSlotLocation(slot.location, language)}</span>
                    </div>
                  </div>
                  <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-xs font-medium text-fg-secondary">
                    {t('services:tests.seatsLeft', { count: slot.remainingCapacity })}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('actions.cancel')}
          </Button>
          <Button
            disabled={!selectedSlotId || !selfAllowed}
            loading={confirmMutation.isPending}
            onClick={() => confirmMutation.mutate()}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
