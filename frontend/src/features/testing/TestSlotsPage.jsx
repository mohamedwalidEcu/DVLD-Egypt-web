import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Power, Trash2, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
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
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

function defaultDateTimeInputs() {
  const start = new Date(Date.now() + 26 * 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const toLocalValue = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  return { start: toLocalValue(start), end: toLocalValue(end) };
}

export function TestSlotsPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManage = hasPermission(PERMISSIONS.SLOTS_MANAGE);

  const [filterTestCode, setFilterTestCode] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const defaults = defaultDateTimeInputs();
  const [formState, setFormState] = useState({
    testTypeId: '',
    startsAt: defaults.start,
    endsAt: defaults.end,
    location: 'Cairo Central Traffic Unit',
    capacity: 10,
    repeatCount: 1,
    allowCitizenBooking: true,
  });

  const testTypesQuery = useQuery({
    queryKey: ['public', 'test-types'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_TEST_TYPES),
  });

  const slotsQuery = useQuery({
    queryKey: ['test-slots', filterTestCode],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.TEST_SLOTS}${
          filterTestCode ? `?testTypeCode=${encodeURIComponent(filterTestCode)}` : ''
        }`
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.TEST_SLOTS, {
        method: 'POST',
        body: {
          testTypeId: formState.testTypeId,
          startsAt: new Date(formState.startsAt).toISOString(),
          endsAt: new Date(formState.endsAt).toISOString(),
          location: formState.location.trim(),
          capacity: Number(formState.capacity),
          repeatCount: Number(formState.repeatCount),
          allowCitizenBooking: Boolean(formState.allowCitizenBooking),
        },
      }),
    onSuccess: () => {
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['test-slots'] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  const patchMutation = useMutation({
    mutationFn: ({ id, patch }) =>
      apiRequest(API_ENDPOINTS.TEST_SLOT_BY_ID(id), {
        method: 'PATCH',
        body: patch,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-slots'] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(API_ENDPOINTS.TEST_SLOT_BY_ID(id), {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['test-slots'] });
    },
  });

  const actionError = patchMutation.error || deleteMutation.error;

  const testTypes = testTypesQuery.data?.data || [];
  const slots = slotsQuery.data?.data || [];

  const openCreateModal = () => {
    const first = testTypes[0];
    setFormState((prev) => ({
      ...prev,
      testTypeId: prev.testTypeId || first?.id || '',
      allowCitizenBooking: first ? first.code !== 'PRACTICAL' : true,
    }));
    setCreateOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:slots.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:slots.subtitle')}</p>
        </div>
        {canManage ? (
          <Button onClick={openCreateModal}>
            <CalendarPlus className="h-4 w-4" />
            {t('admin:slots.createBtn')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardBody className="space-y-4">
          {actionError ? <Alert tone="danger">{t(`errors:${actionError.code}`)}</Alert> : null}

          <div className="max-w-xs">
            <Select value={filterTestCode} onChange={(e) => setFilterTestCode(e.target.value)}>
              <option value="">{t('admin:examiner.allTests')}</option>
              {testTypes.map((tt) => (
                <option key={tt.id} value={tt.code}>
                  {pickLocalized(tt.title, language)}
                </option>
              ))}
            </Select>
          </div>

          {slotsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : slotsQuery.isError ? (
            <ErrorState error={slotsQuery.error} onRetry={slotsQuery.refetch} />
          ) : slots.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('admin:slots.testType')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:slots.startTime')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:slots.location')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:slots.booked')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:slots.citizenSelfBook')}</th>
                    <th className="px-4 py-3 text-start">{t('services:myApps.status')}</th>
                    {canManage ? (
                      <th className="px-4 py-3 text-end">{t('admin:people.columns.actions')}</th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {slots.map((slot) => (
                    <tr key={slot.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3 font-medium">
                        {pickLocalized(slot.testType?.title, language)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{formatCairoDateTime(slot.startsAt, language)}</span>
                          {new Date(slot.endsAt || slot.startsAt).getTime() <= Date.now() ? (
                            <span className="rounded-full bg-status-warning-bg px-2 py-0.5 text-[10px] font-bold text-status-warning-fg">
                              {t('admin:slots.pastSlotBadge')}
                            </span>
                          ) : new Date(slot.startsAt).getTime() <= Date.now() ? (
                            <span className="rounded-full bg-status-info-bg px-2 py-0.5 text-[10px] font-bold text-status-info-fg">
                              {t('admin:slots.ongoingSlotBadge')}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-fg-secondary">{slot.location}</td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code">
                        {slot.bookedCount} / {slot.capacity}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={slot.allowCitizenBooking ? 'active' : 'inactive'}
                          label={t(`status.${slot.allowCitizenBooking ? 'active' : 'inactive'}`)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={slot.isActive ? 'active' : 'inactive'}
                          label={t(`status.${slot.isActive ? 'active' : 'inactive'}`)}
                        />
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              title={t('admin:slots.citizenSelfBook')}
                              onClick={() =>
                                patchMutation.mutate({
                                  id: slot.id,
                                  patch: { allowCitizenBooking: !slot.allowCitizenBooking },
                                })
                              }
                            >
                              <UserCheck className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={t('admin:slots.toggleActive')}
                              onClick={() =>
                                patchMutation.mutate({
                                  id: slot.id,
                                  patch: { isActive: !slot.isActive },
                                })
                              }
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            {slot.bookedCount === 0 ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={deleteMutation.isPending}
                                title={t('admin:slots.deleteBtn')}
                                onClick={() => deleteMutation.mutate(slot.id)}
                              >
                                <Trash2 className="h-4 w-4 text-status-danger-fg" />
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {createOpen ? (
        <Modal
          open={createOpen}
          onOpenChange={setCreateOpen}
          title={t('admin:slots.createBtn')}
          maxWidth="max-w-lg"
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            {createMutation.isError ? (
              <Alert tone="danger">{t(`errors:${createMutation.error.code}`)}</Alert>
            ) : null}

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-fg">{t('admin:slots.testType')}</label>
              <Select
                value={formState.testTypeId}
                onChange={(e) => {
                  const chosen = testTypes.find((tt) => tt.id === e.target.value);
                  setFormState((s) => ({
                    ...s,
                    testTypeId: e.target.value,
                    allowCitizenBooking: chosen ? chosen.code !== 'PRACTICAL' : s.allowCitizenBooking,
                  }));
                }}
              >
                {testTypes.map((tt) => (
                  <option key={tt.id} value={tt.id}>
                    {pickLocalized(tt.title, language)}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">{t('admin:slots.startTime')}</label>
                <Input
                  type="datetime-local"
                  dir="ltr"
                  value={formState.startsAt}
                  onChange={(e) => setFormState((s) => ({ ...s, startsAt: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">{t('admin:slots.endTime')}</label>
                <Input
                  type="datetime-local"
                  dir="ltr"
                  value={formState.endsAt}
                  onChange={(e) => setFormState((s) => ({ ...s, endsAt: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-fg">{t('admin:slots.location')}</label>
              <Input
                value={formState.location}
                onChange={(e) => setFormState((s) => ({ ...s, location: e.target.value }))}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">{t('admin:slots.capacity')}</label>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  dir="ltr"
                  value={formState.capacity}
                  onChange={(e) => setFormState((s) => ({ ...s, capacity: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">{t('admin:slots.repeatDays')}</label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  dir="ltr"
                  value={formState.repeatCount}
                  onChange={(e) => setFormState((s) => ({ ...s, repeatCount: e.target.value }))}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border-strong text-brand"
                checked={formState.allowCitizenBooking}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, allowCitizenBooking: e.target.checked }))
                }
              />
              <span>{t('admin:slots.citizenSelfBook')}</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" loading={createMutation.isPending}>
                {t('actions.save')}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
