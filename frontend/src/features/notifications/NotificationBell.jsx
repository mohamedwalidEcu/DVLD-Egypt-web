import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { formatNotificationContent } from './notificationFormatter.js';

export function NotificationBell() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const unreadQuery = useQuery({
    queryKey: ['me', 'notifications', 'unread-count'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_NOTIFICATIONS_UNREAD_COUNT),
    refetchInterval: 30_000,
  });

  const previewQuery = useQuery({
    queryKey: ['me', 'notifications', 'preview'],
    queryFn: () => apiRequest(`${API_ENDPOINTS.ME_NOTIFICATIONS}?page=1&limit=6`),
    enabled: open,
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

  useEffect(() => {
    function handleOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const unreadCount = unreadQuery.data?.data?.unreadCount || 0;
  const items = previewQuery.data?.data || [];

  const handleNotificationClick = (item) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    setOpen(false);
    if (item.link) {
      navigate(item.link);
    } else {
      navigate('/portal/notifications');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle text-fg transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        aria-label={t('portal:notifications.bellLabel')}
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -end-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-status-danger-fg px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={t('portal:notifications.title')}
          className="absolute end-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border-subtle bg-surface shadow-lg sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <span className="text-sm font-bold text-fg">{t('portal:notifications.title')}</span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                disabled={markAllMutation.isPending}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t('portal:notifications.markAllRead')}
              </button>
            ) : null}
          </div>

          <div className="max-h-80 divide-y divide-border-subtle overflow-y-auto">
            {previewQuery.isLoading ? (
              <div className="p-4 text-center text-xs text-fg-muted">{t('states.loading')}</div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-xs text-fg-muted">
                {t('portal:notifications.empty')}
              </div>
            ) : (
              items.map((item) => {
                const { title, body } = formatNotificationContent(item, t, language);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className={`flex w-full flex-col gap-1 px-4 py-3 text-start transition-colors hover:bg-surface-subtle ${
                      !item.isRead ? 'bg-status-info-bg/35' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-fg">{title}</span>
                      {!item.isRead ? (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" />
                      ) : null}
                    </div>
                    {body ? <p className="text-xs text-fg-secondary line-clamp-2">{body}</p> : null}
                    <span className="text-[11px] text-fg-muted">
                      {formatCairoDateTime(item.createdAt, language)}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-border-subtle px-4 py-2.5 text-center">
            <Link
              to="/portal/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              <span>{t('portal:notifications.viewAll')}</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
