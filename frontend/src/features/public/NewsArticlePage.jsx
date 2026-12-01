import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Newspaper, Pin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { sanitizeNewsHtmlClient } from '../../lib/formatters/safeHtml.js';

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(
  /\/api\/v1\/?$/,
  ''
);

export function NewsArticlePage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { language } = useLocale();

  const articleQuery = useQuery({
    queryKey: ['public', 'news', 'detail', slug],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_NEWS_BY_SLUG(slug)),
  });

  if (articleQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (articleQuery.isError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10">
        <Link
          to="/news"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
        >
          <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
          {t('public:newsPage.backToNews')}
        </Link>
        <Alert tone="warning">{t('public:newsPage.notFound')}</Alert>
      </div>
    );
  }

  const article = articleQuery.data.data;
  const localizedHtml = sanitizeNewsHtmlClient(pickLocalized(article.content, language));

  return (
    <article className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeroBanner
        compact
        eyebrow={t('nav.news')}
        EyebrowIcon={Newspaper}
        title={pickLocalized(article.title, language)}
        subtitle={pickLocalized(article.summary, language)}
        breadcrumbs={[
          { label: t('nav.home'), to: '/' },
          { label: t('nav.news'), to: '/news' },
        ]}
        image="/images/civic-center.jpg"
      />

      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/news"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"
          >
            <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            {t('public:newsPage.backToNews')}
          </Link>

          <div className="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-brand" />
              {t('public:newsPage.publishedOn', {
                date: formatCairoDate(article.publishedAt, language),
              })}
            </span>
            {article.isPinned ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-status-warning-bg px-2.5 py-0.5 font-bold text-status-warning-fg">
                <Pin className="h-3 w-3" />
                {t('public:newsPreview.pinned')}
              </span>
            ) : null}
          </div>
        </div>

        {article.coverImage?.url ? (
          <img
            src={`${API_ORIGIN}${article.coverImage.url}`}
            alt={
              pickLocalized(article.coverImage.alt, language) ||
              pickLocalized(article.title, language)
            }
            className="max-h-96 w-full rounded-2xl border border-border-subtle object-cover shadow-md"
          />
        ) : null}

        <Card>
          <CardBody>
            <div
              className="space-y-4 text-sm leading-7 text-fg [&_a]:text-brand [&_a]:underline [&_blockquote]:border-s-4 [&_blockquote]:border-brand [&_blockquote]:ps-4 [&_blockquote]:italic [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:ps-6 [&_ul]:list-disc [&_ul]:ps-6"
              dangerouslySetInnerHTML={{ __html: localizedHtml }}
            />
          </CardBody>
        </Card>
      </div>
    </article>
  );
}
