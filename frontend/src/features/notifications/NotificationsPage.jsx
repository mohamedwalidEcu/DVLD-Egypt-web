import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { formatNotificationContent } from './notificationFormatter.js';

export function NotificationsPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const queryClient = useQueryClient();
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread'
  const [page, setPage] = useState(1);

  const notificationsQuery = useQuery({
    queryKey: ['me', 'notifications', 'list', filterMode, page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (filterMode === 'unread') params.set('unreadOnly', 'true');
      return apiRequest(`${API_ENDPOINTS.ME_NOTIFICATIONS}?${params.toString()}`);
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => apiRequest(API_ENDPOINTS.ME_NOTIFICATION_READ(id), { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'overview'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiRequest(API_ENDPOINTS.ME_NOTIFICATIONS_READ_ALL, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'overview'] });
    },
  });

  const items = notificationsQuery.data?.data || [];
  const meta = notificationsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('portal:notifications.bellLabel')}
        EyebrowIcon={Bell}
        title={t('portal:notifications.title')}
        subtitle={t('portal:notifications.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('portal:notifications.bellLabel') },
        ]}
        image="/images/civic-center.jpg"
        actions={
          <Button
            size="sm"
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending}
          >
            <CheckCheck className="h-4 w-4" />
            {t('portal:notifications.markAllRead')}
          </Button>
        }
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setFilterMode('all');
            setPage(1);
          }}
          className={`cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold transition-all ${
            filterMode === 'all'
              ? 'bg-brand text-brand-fg shadow-xs'
              : 'border border-border-subtle bg-surface text-fg-secondary hover:border-brand/45'
          }`}
        >
          {t('portal:notifications.filterAll')}
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterMode('unread');
            setPage(1);
          }}
          className={`cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold transition-all ${
            filterMode === 'unread'
              ? 'bg-brand text-brand-fg shadow-xs'
              : 'border border-border-subtle bg-surface text-fg-secondary hover:border-brand/45'
          }`}
        >
          {t('portal:notifications.filterUnread')}
        </button>
      </div>

      {notificationsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : notificationsQuery.isError ? (
        <ErrorState error={notificationsQuery.error} onRetry={notificationsQuery.refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          Icon={Bell}
          title={t('portal:notifications.empty')}
          description={t('portal:notifications.emptyDesc')}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const { title, body } = formatNotificationContent(item, t, language);
            return (
              <Card
                key={item.id}
                className={!item.isRead ? 'border-brand/40 bg-status-danger-bg/20' : ''}
              >
                <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!item.isRead ? (
                        <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
                      ) : null}
                      <h2 className="text-sm font-bold text-fg">{title}</h2>
                    </div>
                    {body ? <p className="text-sm text-fg-secondary">{body}</p> : null}
                    <p className="text-xs text-fg-muted">
                      {formatCairoDateTime(item.createdAt, language)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!item.isRead ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => markReadMutation.mutate(item.id)}
                        disabled={markReadMutation.isPending}
                      >
                        <Check className="h-4 w-4" />
                        {t('portal:notifications.markRead')}
                      </Button>
                    ) : null}
                    {item.link ? (
                      <Link to={item.link}>
                        <Button variant="secondary" size="sm">
                          <ExternalLink className="h-4 w-4" />
                          {t('portal:notifications.openTarget')}
                        </Button>
                      </Link>
                    ) : null}
                  </div>
                </CardBody>
              </Card>
            );
          })}

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t('actions.back')}
              </Button>
              <span className="text-xs font-semibold text-fg-muted tabular-nums">
                {page} / {meta.totalPages}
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
        </div>
      )}
    </div>
  );
}
