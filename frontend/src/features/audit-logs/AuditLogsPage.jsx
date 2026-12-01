import { useQuery } from '@tanstack/react-query';
import { Eye, Filter, ScrollText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';

const ENTITY_TYPES = [
  'Application',
  'Payment',
  'TestAppointment',
  'Test',
  'License',
  'DetainedLicense',
  'InternationalLicense',
  'Person',
  'Document',
  'User',
  'Role',
  'News',
  'Setting',
];

export function AuditLogsPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    action: '',
    entityType: '',
    requestId: '',
    from: '',
    to: '',
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [selectedLog, setSelectedLog] = useState(null);

  const logsQuery = useQuery({
    queryKey: ['admin', 'audit-logs', page, appliedFilters],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (appliedFilters.action.trim()) params.set('action', appliedFilters.action.trim());
      if (appliedFilters.entityType) params.set('entityType', appliedFilters.entityType);
      if (appliedFilters.requestId.trim()) params.set('requestId', appliedFilters.requestId.trim());
      if (appliedFilters.from) params.set('from', appliedFilters.from);
      if (appliedFilters.to) params.set('to', appliedFilters.to);
      return apiRequest(`${API_ENDPOINTS.AUDIT_LOGS}?${params.toString()}`);
    },
  });

  const items = logsQuery.data?.data || [];
  const meta = logsQuery.data?.meta;

  const handleApply = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const handleReset = () => {
    const clean = { action: '', entityType: '', requestId: '', from: '', to: '' };
    setFilters(clean);
    setAppliedFilters(clean);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fg">{t('admin:audit.title')}</h1>
        <p className="mt-1 text-sm text-fg-secondary">{t('admin:audit.subtitle')}</p>
      </div>

      <Card>
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Filter className="h-4 w-4 text-brand" />
              {t('admin:audit.filtersTitle')}
            </span>
          }
        />
        <CardBody>
          <form onSubmit={handleApply} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              label={t('admin:audit.filters.action')}
              placeholder="e.g. license.issued"
              value={filters.action}
              onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))}
            />
            <Select
              label={t('admin:audit.filters.entityType')}
              value={filters.entityType}
              onChange={(e) => setFilters((f) => ({ ...f, entityType: e.target.value }))}
            >
              <option value="">{t('admin:audit.filters.allEntities')}</option>
              {ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
            <Input
              label={t('admin:audit.filters.requestId')}
              placeholder="req-..."
              value={filters.requestId}
              onChange={(e) => setFilters((f) => ({ ...f, requestId: e.target.value }))}
            />
            <Input
              type="date"
              label={t('admin:audit.filters.from')}
              value={filters.from}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            />
            <Input
              type="date"
              label={t('admin:audit.filters.to')}
              value={filters.to}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            />

            <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-5">
              <Button type="submit" size="sm">
                {t('actions.search')}
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
                {t('actions.reset')}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="overflow-x-auto p-0">
          {logsQuery.isLoading ? (
            <div className="p-4">
              <Skeleton className="h-48 w-full" />
            </div>
          ) : logsQuery.isError ? (
            <div className="p-4">
              <ErrorState error={logsQuery.error} onRetry={logsQuery.refetch} />
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              Icon={ScrollText}
              title={t('states.emptyTitle')}
              description={t('states.emptyDescription')}
            />
          ) : (
            <table className="w-full text-start text-sm">
              <thead className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                <tr>
                  <th className="px-4 py-3 text-start">{t('admin:audit.columns.at')}</th>
                  <th className="px-4 py-3 text-start">{t('admin:audit.columns.actor')}</th>
                  <th className="px-4 py-3 text-start">{t('admin:audit.columns.action')}</th>
                  <th className="px-4 py-3 text-start">{t('admin:audit.columns.entity')}</th>
                  <th className="px-4 py-3 text-start">{t('admin:audit.columns.summary')}</th>
                  <th className="px-4 py-3 text-start">{t('admin:audit.columns.details')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((log) => (
                  <tr key={log._id} className="hover:bg-surface-subtle/50">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-fg-muted">
                      {formatCairoDateTime(log.at, language)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold text-fg">
                        {log.actorUserId?.username || log.actorAccountType}
                      </span>
                      <span className="ms-1.5 rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] text-fg-muted">
                        {log.actorAccountType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span dir="ltr" className="font-mono-code rounded bg-status-info-bg px-2 py-0.5 text-xs font-medium text-brand">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-fg-secondary">{log.entityType}</td>
                    <td className="px-4 py-3 text-xs text-fg">
                      {pickLocalized(log.summary, language) || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedLog(log)}
                      >
                        <Eye className="h-4 w-4" />
                        {t('admin:audit.inspectDiff')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {t('actions.back')}
          </Button>
          <span className="text-xs text-fg-muted tabular-nums">
            {page} / {meta.totalPages} ({meta.total})
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            {t('actions.next')}
          </Button>
        </div>
      ) : null}

      <Modal
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
        title={t('admin:audit.drawerTitle')}
        maxWidth="max-w-2xl"
      >
        {selectedLog ? (
          <div className="space-y-4">
            <dl className="grid gap-3 rounded-lg border border-border-subtle bg-surface-subtle p-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-fg-muted">{t('admin:audit.columns.action')}</dt>
                <dd dir="ltr" className="mt-0.5 font-mono-code font-bold text-fg">
                  {selectedLog.action}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('admin:audit.columns.at')}</dt>
                <dd className="mt-0.5 font-semibold text-fg">
                  {formatCairoDateTime(selectedLog.at, language)}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('admin:audit.columns.actor')}</dt>
                <dd className="mt-0.5 text-fg">
                  {selectedLog.actorUserId?.username || selectedLog.actorAccountType} ({selectedLog.actorAccountType})
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('states.requestId')}</dt>
                <dd dir="ltr" className="mt-0.5 font-mono-code text-fg">
                  {selectedLog.requestId || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('admin:audit.ipAddress')}</dt>
                <dd dir="ltr" className="mt-0.5 font-mono-code text-fg">
                  {selectedLog.ip || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('admin:audit.columns.entity')}</dt>
                <dd dir="ltr" className="mt-0.5 font-mono-code text-fg">
                  {selectedLog.entityType} {selectedLog.entityId ? `#${selectedLog.entityId}` : ''}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-fg-secondary">
                {t('admin:audit.diffHeading')}
              </h3>
              {!selectedLog.changes ? (
                <p className="rounded-lg border border-border-subtle p-4 text-center text-xs text-fg-muted">
                  {t('admin:audit.noDiffRecorded')}
                </p>
              ) : selectedLog.changes.before || selectedLog.changes.after ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-status-danger-fg/30 bg-status-danger-bg/25 p-3">
                    <p className="mb-1.5 text-xs font-bold text-status-danger-fg">
                      {t('admin:audit.before')}
                    </p>
                    <pre dir="ltr" className="overflow-x-auto font-mono-code text-xs text-fg">
                      {JSON.stringify(selectedLog.changes.before || {}, null, 2)}
                    </pre>
                  </div>
                  <div className="rounded-lg border border-status-success-fg/30 bg-status-success-bg/25 p-3">
                    <p className="mb-1.5 text-xs font-bold text-status-success-fg">
                      {t('admin:audit.after')}
                    </p>
                    <pre dir="ltr" className="overflow-x-auto font-mono-code text-xs text-fg">
                      {JSON.stringify(selectedLog.changes.after || {}, null, 2)}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3">
                  <pre dir="ltr" className="overflow-x-auto font-mono-code text-xs text-fg">
                    {JSON.stringify(selectedLog.changes, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
