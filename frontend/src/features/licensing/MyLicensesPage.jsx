import { useQuery } from '@tanstack/react-query';
import { Globe, IdCard, Printer, RefreshCw, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/data-display/EmptyState.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { InternationalLicensePreviewCard } from './InternationalLicensePreviewCard.jsx';
import { LicensePreviewCard } from './LicensePreviewCard.jsx';

export function MyLicensesPage() {
  const { t } = useTranslation();

  const licensesQuery = useQuery({
    queryKey: ['me', 'licenses'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_LICENSES),
  });

  const intlQuery = useQuery({
    queryKey: ['me', 'international-licenses'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_INTERNATIONAL_LICENSES),
  });

  const licenses = licensesQuery.data?.data || [];
  const intlLicenses = intlQuery.data?.data || [];

  return (
    <div className="space-y-8">
      <PageHeroBanner
        compact
        eyebrow={t('nav.licenses')}
        EyebrowIcon={IdCard}
        title={t('services:licenses.title')}
        subtitle={t('services:licenses.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.licenses') },
        ]}
        image="/images/hero-boulevard.jpg"
        actions={
          <>
            {licenses.length > 0 ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-fg backdrop-blur-xs transition-colors hover:bg-surface-subtle dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
              >
                <Printer className="h-4 w-4" />
                <span>{t('actions.print')}</span>
              </button>
            ) : null}
            <Link to="/portal/services">
              <Button>{t('portal:browseServices')}</Button>
            </Link>
          </>
        }
      />

      {licensesQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : licensesQuery.isError ? (
        <ErrorState error={licensesQuery.error} onRetry={licensesQuery.refetch} />
      ) : licenses.length === 0 ? (
        <EmptyState
          action={
            <Link to="/portal/services">
              <Button>{t('portal:browseServices')}</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {licenses.map((lic) => (
            <LicensePreviewCard
              key={lic.id}
              license={lic}
              footer={
                lic.isActive ? (
                  <>
                    {lic.isDetained ? (
                      <Link to="/portal/apply/RELEASE_DETAINED_LICENSE">
                        <Button size="sm" variant="destructive">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {t('services:licenses.actions.releaseDetention')}
                        </Button>
                      </Link>
                    ) : (
                      <>
                        <Link to={`/portal/apply/RENEW_LICENSE?licenseId=${lic.id}`}>
                          <Button size="sm" variant="secondary">
                            <RefreshCw className="h-3.5 w-3.5" />
                            {t('services:licenses.actions.renew')}
                          </Button>
                        </Link>
                        {lic.derivedStatus === 'active' ? (
                          <>
                            <Link to={`/portal/apply/REPLACE_LOST_LICENSE?licenseId=${lic.id}`}>
                              <Button size="sm" variant="secondary">
                                {t('services:licenses.actions.replaceLost')}
                              </Button>
                            </Link>
                            <Link to={`/portal/apply/REPLACE_DAMAGED_LICENSE?licenseId=${lic.id}`}>
                              <Button size="sm" variant="secondary">
                                {t('services:licenses.actions.replaceDamaged')}
                              </Button>
                            </Link>
                            {lic.licenseClass?.isInternationalEligible ? (
                              <Link
                                to={`/portal/apply/NEW_INTERNATIONAL_LICENSE?licenseId=${lic.id}`}
                              >
                                <Button size="sm">
                                  <Globe className="h-3.5 w-3.5" />
                                  {t('services:licenses.actions.international')}
                                </Button>
                              </Link>
                            ) : null}
                          </>
                        ) : null}
                      </>
                    )}
                  </>
                ) : null
              }
            />
          ))}
        </div>
      )}

      {/* International Driving Licenses */}
      {intlLicenses.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-400">
              <Globe className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-extrabold text-fg">{t('services:licenses.intlTitle')}</h2>
          </div>
          <div className="space-y-5">
            {intlLicenses.map((intl) => (
              <InternationalLicensePreviewCard key={intl.id} license={intl} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
