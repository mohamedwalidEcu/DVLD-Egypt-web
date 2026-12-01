import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { EGYPTIAN_GOVERNORATES } from '../../constants/governorates.js';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { CreatePersonModal } from './CreatePersonModal.jsx';

export function PeopleManagementPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.PEOPLE_CREATE);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const peopleQuery = useQuery({
    queryKey: ['people', { q: search, page }],
    queryFn: () =>
      apiRequest(
        `${API_ENDPOINTS.PEOPLE}?page=${page}&limit=20${
          search ? `&q=${encodeURIComponent(search)}` : ''
        }`
      ),
  });

  const people = peopleQuery.data?.data || [];
  const meta = peopleQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:people.title')}</h1>
          <p className="mt-1 text-sm text-fg-secondary">{t('admin:people.subtitle')}</p>
        </div>
        {canCreate ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {t('admin:people.createButton')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-fg-muted" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('admin:people.searchPlaceholder')}
              className="ps-9"
            />
          </div>

          {peopleQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : peopleQuery.isError ? (
            <ErrorState error={peopleQuery.error} onRetry={peopleQuery.refetch} />
          ) : people.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-subtle text-xs font-semibold text-fg-secondary">
                    <th className="px-4 py-3 text-start">
                      {t('admin:people.columns.personNumber')}
                    </th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.fullName')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.nationalId')}</th>
                    <th className="px-4 py-3 text-start">{t('admin:people.columns.phone')}</th>
                    <th className="px-4 py-3 text-start">
                      {t('admin:people.columns.governorate')}
                    </th>
                    <th className="px-4 py-3 text-end">{t('admin:people.columns.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {people.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-subtle/60">
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code font-medium">
                        #{p.personNumber}
                      </td>
                      <td className="px-4 py-3 font-medium">{p.fullName}</td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code text-fg-muted">
                        {p.nationalId}
                      </td>
                      <td dir="ltr" className="px-4 py-3 text-start font-mono-code text-fg-muted">
                        {p.phone}
                      </td>
                      <td className="px-4 py-3">
                        {EGYPTIAN_GOVERNORATES[p.address?.governorateCode]?.[language] || '—'}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <Link to={`/admin/people/${p.id}`}>
                          <Button size="sm" variant="secondary">
                            <Eye className="h-3.5 w-3.5" />
                            {t('admin:people.viewDetails')}
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t('actions.back')}
              </Button>
              <span className="text-xs text-fg-muted tabular-nums">
                {page} / {meta.totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('actions.next')}
              </Button>
            </div>
          ) : null}
        </CardBody>
      </Card>

      {createOpen ? (
        <CreatePersonModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          language={language}
          onCreated={() => {
            queryClient.invalidateQueries({ queryKey: ['people'] });
            setCreateOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
