import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Newspaper, Pin } from 'lucide-react';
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
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(
  /\/api\/v1\/?$/,
  ''
);

export function NewsListPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const [page, setPage] = useState(1);

  const newsQuery = useQuery({
    queryKey: ['public', 'news', 'list', page],
    queryFn: () => apiRequest(`${API_ENDPOINTS.PUBLIC_NEWS}?page=${page}&limit=9`),
  });

  const articles = newsQuery.data?.data || [];
  const meta = newsQuery.data?.meta;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeroBanner
        eyebrow={t('nav.news')}
        EyebrowIcon={Newspaper}
        title={t('public:newsPage.title')}
        subtitle={t('public:newsPage.subtitle')}
        breadcrumbs={[
          { label: t('nav.home'), to: '/' },
          { label: t('nav.news') },
        ]}
        image="/images/civic-center.jpg"
      />

      {newsQuery.isLoading ? (
        <div className="grid gap-6 md:grid-cols-3">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : newsQuery.isError ? (
        <ErrorState error={newsQuery.error} onRetry={newsQuery.refetch} />
      ) : articles.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {articles.map((article) => (
            <Card
              key={article.id}
              className="group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-brand/45 hover:shadow-lg"
            >
              {article.coverImage?.url ? (
                <img
                  src={`${API_ORIGIN}${article.coverImage.url}`}
                  alt={
                    pickLocalized(article.coverImage.alt, language) ||
                    pickLocalized(article.title, language)
                  }
                  className="h-48 w-full border-b border-border-subtle object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              ) : (
                <div className="flex h-44 items-center justify-center border-b border-border-subtle bg-gradient-to-br from-[#081529] via-[#102648] to-[#881337] text-white">
                  <Newspaper className="h-10 w-10 text-white/40" />
                </div>
              )}
              <CardBody className="flex flex-1 flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                    <span>{formatCairoDate(article.publishedAt, language)}</span>
                    {article.isPinned ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-status-warning-bg px-2.5 py-0.5 text-[11px] font-bold text-status-warning-fg">
                        <Pin className="h-3 w-3" />
                        {t('public:newsPreview.pinned')}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="text-lg font-bold text-fg transition-colors group-hover:text-brand">
                    {pickLocalized(article.title, language)}
                  </h2>
                  <p className="line-clamp-3 text-sm leading-relaxed text-fg-secondary">
                    {pickLocalized(article.summary, language)}
                  </p>
                </div>
                <Link to={`/news/${article.slug}`}>
                  <Button variant="secondary" size="sm">
                    <span>{t('public:newsPreview.readMore')}</span>
                    <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                  </Button>
                </Link>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-border-subtle pt-4 text-sm">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            {t('actions.back')}
          </Button>
          <span className="font-semibold text-fg-muted">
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
  );
}
