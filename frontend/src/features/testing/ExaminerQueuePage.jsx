import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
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

export function ExaminerQueuePage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canRecord = hasPermission(PERMISSIONS.TESTS_RECORD);
  const canManageAppts = hasPermission(PERMISSIONS.APPOINTMENTS_MANAGE);

  const [testTypeCode, setTestTypeCode] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('scheduled');

  const [gradingAppt, setGradingAppt] = useState(null);
  const [resultChoice, setResultChoice] = useState('pass');
  const [scoreValue, setScoreValue] = useState(80);
  const [notesValue, setNotesValue] = useState('');

  const testTypesQuery = useQuery({
    queryKey: ['public', 'test-types'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_TEST_TYPES),
  });

  const queryParams = new URLSearchParams({ status: statusFilter });
  if (testTypeCode) queryParams.set('testTypeCode', testTypeCode);
  if (dateFilter) queryParams.set('date', dateFilter);

  const queueQuery = useQuery({
    queryKey: ['tests', 'queue', { testTypeCode, dateFilter, statusFilter }],
    queryFn: () => apiRequest(`${API_ENDPOINTS.TESTS_QUEUE}?${queryParams.toString()}`),
  });

  const recordMutation = useMutation({
    mutationFn: () => {
      const requiresScore = Boolean(gradingAppt?.testType?.requiresScore);
      return apiRequest(API_ENDPOINTS.TESTS, {
        method: 'POST',
        body: {
          appointmentId: gradingAppt.id,
          result: requiresScore ? undefined : resultChoice,
          score: requiresScore ? Number(scoreValue) : undefined,
          notes: notesValue.trim(),
        },
      });
    },
    onSuccess: () => {
      setGradingAppt(null);
      setNotesValue('');
      queryClient.invalidateQueries({ queryKey: ['tests'] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const noShowMutation = useMutation({
    mutationFn: (id) => apiRequest(API_ENDPOINTS.TEST_APPOINTMENT_NO_SHOW(id), { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tests'] });
      queryClient.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  const testTypes = testTypesQuery.data?.data || [];
  const items = queueQuery.data?.data || [];

  const openGradeModal = (appt) => {
    setGradingAppt(appt);
    setResultChoice('pass');
    setScoreValue(appt.testType?.passingScore ?? 75);
    setNotesValue('');
    recordMutation.reset();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fg">{t('admin:examiner.title')}</h1>
        <p className="mt-1 text-sm text-fg-secondary">{t('admin:examiner.subtitle')}</p>
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select value={testTypeCode} onChange={(e) => setTestTypeCode(e.target.value)}>
              <option value="">{t('admin:examiner.allTests')}</option>
              {testTypes.map((tt) => (
                <option key={tt.id} value={tt.code}>
                  {pickLocalized(tt.title, language)}
                </option>
              ))}
            </Select>

            <Input
              type="date"
              dir="ltr"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />

            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="scheduled">{t('services:tests.appointmentStatuses.scheduled')}</option>
              <option value="completed">{t('services:tests.appointmentStatuses.completed')}</option>
              <option value="no_show">{t('services:tests.appointmentStatuses.no_show')}</option>
            </Select>
          </div>

          {noShowMutation.isError ? (
            <Alert tone="danger">{t(`errors:${noShowMutation.error.code}`)}</Alert>
          ) : null}

          {queueQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : queueQuery.isError ? (
            <ErrorState error={queueQuery.error} onRetry={queueQuery.refetch} />
          ) : items.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">{t('services:appointments.apptNumber')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('services:appointments.testName')}</th>
                    <th className="px-4 py-3 text-start">{t('services:appointments.dateTime')}</th>
                    <th className="px-4 py-3 text-start">{t('services:appointments.status')}</th>
                    <th className="px-4 py-3 text-end">{t('admin:people.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        #{item.appointmentNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{item.applicant?.fullName}</div>
                        <div className="text-xs text-fg-muted">
                          {item.applicant?.nationalId}
                          {item.application ? (
                            <>
                              {' · '}
                              <Link
                                to={`/admin/applications/${item.application.id}`}
                                className="text-brand hover:underline"
                              >
                                #{item.application.applicationNumber}
                              </Link>
                            </>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {pickLocalized(item.testType?.title, language)}
                        </div>
                        <div className="text-xs text-fg-muted">
                          {t('services:tests.attemptCount', { count: item.attemptNumber })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {formatCairoDateTime(item.appointmentDate, language)}
                      </td>
                      <td className="px-4 py-3">
                        {item.recordedTest ? (
                          <StatusBadge
                            status={item.recordedTest.result}
                            label={`${t(`admin:examiner.${item.recordedTest.result}`)}${
                              item.recordedTest.score !== null ? ` (${item.recordedTest.score})` : ''
                            }`}
                          />
                        ) : (
                          <StatusBadge
                            status={item.status}
                            label={t(`services:tests.appointmentStatuses.${item.status}`)}
                          />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.status === 'scheduled' && !item.isLocked ? (
                            <>
                              {canRecord ? (
                                <Button size="sm" onClick={() => openGradeModal(item)}>
                                  <ClipboardCheck className="h-3.5 w-3.5" />
                                  {t('admin:examiner.gradeBtn')}
                                </Button>
                              ) : null}
                              {canManageAppts ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  loading={noShowMutation.isPending}
                                  onClick={() => noShowMutation.mutate(item.id)}
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  {t('admin:examiner.noShowBtn')}
                                </Button>
                              ) : null}
                            </>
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

      {gradingAppt ? (
        <Modal
          open={Boolean(gradingAppt)}
          onOpenChange={(open) => {
            if (!open) setGradingAppt(null);
          }}
          title={t('admin:examiner.modalTitle', { number: gradingAppt.appointmentNumber })}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              recordMutation.mutate();
            }}
          >
            {recordMutation.isError ? (
              <Alert tone="danger">{t(`errors:${recordMutation.error.code}`)}</Alert>
            ) : null}

            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3 text-sm">
              <p className="font-semibold text-fg">{gradingAppt.applicant?.fullName}</p>
              <p className="text-xs text-fg-secondary">
                {pickLocalized(gradingAppt.testType?.title, language)}
              </p>
            </div>

            {gradingAppt.testType?.requiresScore ? (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">
                  {t('admin:examiner.scoreLabel')}
                </label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  dir="ltr"
                  value={scoreValue}
                  onChange={(e) => setScoreValue(e.target.value)}
                />
                <p className="text-xs text-fg-muted">
                  {t('admin:examiner.passingRule', {
                    min: gradingAppt.testType.passingScore ?? 70,
                  })}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">
                  {t('admin:examiner.resultLabel')}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {['pass', 'fail'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setResultChoice(opt)}
                      className={`rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                        resultChoice === opt
                          ? opt === 'pass'
                            ? 'border-status-success-fg bg-status-success-bg text-status-success-fg'
                            : 'border-status-danger-fg bg-status-danger-bg text-status-danger-fg'
                          : 'border-border-subtle bg-surface text-fg-secondary'
                      }`}
                    >
                      {t(`admin:examiner.${opt}`)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-fg">
                {t('admin:examiner.notesLabel')}
              </label>
              <Input value={notesValue} onChange={(e) => setNotesValue(e.target.value)} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setGradingAppt(null)}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" loading={recordMutation.isPending}>
                {t('admin:examiner.saveResult')}
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
