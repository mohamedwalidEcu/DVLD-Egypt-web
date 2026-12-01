import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ClipboardCheck,
  FileWarning,
  Globe,
  Grid,
  IdCard,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { VehicleIllustration } from '../../components/data-display/VehicleIllustration.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';

const SERVICE_ICONS = {
  NEW_LOCAL_LICENSE: IdCard,
  RETAKE_TEST: RotateCcw,
  RENEW_LICENSE: RefreshCw,
  REPLACE_LOST_LICENSE: FileWarning,
  REPLACE_DAMAGED_LICENSE: ClipboardCheck,
  RELEASE_DETAINED_LICENSE: ShieldAlert,
  NEW_INTERNATIONAL_LICENSE: Globe,
};

export function ServicesCatalogPage() {
  const { t } = useTranslation();
  const { language } = useLocale();

  const servicesQuery = useQuery({
    queryKey: ['public', 'services'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_SERVICES),
  });

  const classesQuery = useQuery({
    queryKey: ['public', 'license-classes'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_LICENSE_CLASSES),
  });

  if (servicesQuery.isLoading || classesQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (servicesQuery.isError) {
    return <ErrorState error={servicesQuery.error} onRetry={servicesQuery.refetch} />;
  }

  const services = servicesQuery.data?.data || [];
  const classes = classesQuery.data?.data || [];

  return (
    <div className="space-y-8">
      <PageHeroBanner
        compact
        eyebrow={t('nav.services')}
        EyebrowIcon={Grid}
        title={t('services:catalog.title')}
        subtitle={t('services:catalog.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.services') },
        ]}
        image="/images/civic-center.jpg"
      />

      {/* Seven Services Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {services.map((srv) => {
          const isDirectApply = srv.code !== 'RETAKE_TEST' && srv.isOnlineEnabled;
          const targetPath =
            srv.code === 'RETAKE_TEST' ? '/portal/applications' : `/portal/apply/${srv.code}`;
          const ServiceIcon = SERVICE_ICONS[srv.code] || IdCard;
          return (
            <Card
              key={srv.id}
              className="group flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/45 hover:shadow-md"
            >
              <CardBody className="flex h-full flex-col justify-between gap-5">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-brand">
                    <ServiceIcon className="h-6 w-6" />
                  </span>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-fg group-hover:text-brand">
                      {pickLocalized(srv.title, language)}
                    </h2>
                    <p className="text-xs leading-relaxed text-fg-secondary">
                      {pickLocalized(srv.description, language)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3.5">
                  <div className="text-xs text-fg-muted">
                    {t('services:catalog.feeLabel')}:{' '}
                    <MoneyDisplay piasters={srv.feePiasters} className="text-sm font-bold text-fg" />
                  </div>
                  {srv.isOnlineEnabled || srv.code === 'RETAKE_TEST' ? (
                    <Link to={targetPath}>
                      <Button size="sm" variant={isDirectApply ? 'primary' : 'secondary'}>
                        <span>
                          {isDirectApply ? t('services:catalog.applyNow') : t('nav.myApps')}
                        </span>
                        <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                      </Button>
                    </Link>
                  ) : (
                    <span className="rounded-full bg-status-neutral-bg px-3 py-1 text-xs font-medium text-status-neutral-fg">
                      {t('errors:SERVICE_ONLINE_DISABLED')}
                    </span>
                  )}
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Seven License Classes Visual Showcase */}
      <div className="space-y-4">
        <h2 className="text-xl font-extrabold text-fg">{t('services:catalog.classesTitle')}</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => (
            <Card key={cls.id} className="group overflow-hidden">
              <CardBody className="flex h-full flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  <VehicleIllustration code={cls.code} />
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-fg">{pickLocalized(cls.name, language)}</p>
                    {cls.isInternationalEligible ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-success-bg px-2 py-0.5 text-[11px] font-semibold text-status-success-fg">
                        <ShieldCheck className="h-3 w-3" />
                        {t('admin:configuration.internationalBadge')}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs leading-relaxed text-fg-muted">
                    {pickLocalized(cls.description, language)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-fg-secondary">
                  <span>
                    {t('services:catalog.minAge', { age: cls.minimumAge })} ·{' '}
                    {t('services:catalog.validity', { years: cls.validityYears })}
                  </span>
                  <MoneyDisplay piasters={cls.feePiasters} className="text-sm font-bold text-brand" />
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
