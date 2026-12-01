import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ProtectedImage } from '../../components/data-display/ProtectedImage.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { formatCairoDate } from '../../lib/formatters/dates.js';

export function InternationalLicensePreviewCard({ license, footer = null }) {
  const { t } = useTranslation();
  const { language } = useLocale();

  const latinName = license.holder?.fullNameEn;
  const arabicName = license.holder?.fullName;
  const primaryName =
    language === 'en' ? latinName || arabicName || '—' : arabicName || latinName || '—';
  const secondaryName =
    language === 'en'
      ? arabicName && arabicName !== primaryName
        ? arabicName
        : null
      : latinName && latinName !== primaryName
      ? latinName
      : null;

  return (
    <div className="print-avoid-break overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-md">
      {/* Official International Driving Permit Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#081529] via-[#13315c] to-[#0f766e] px-5 py-3.5 text-white rtl:bg-gradient-to-l">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-amber-300">
            <Globe className="h-4 w-4" />
          </span>
          <div>
            <span className="block text-xs font-extrabold tracking-wide text-white sm:text-sm">
              {t('services:licenses.intlHeader')}
            </span>
          </div>
        </div>
        <StatusBadge
          status={license.derivedStatus}
          label={t(`services:licenses.derivedStatuses.${license.derivedStatus}`)}
        />
      </div>

      <div className="grid gap-5 p-5 sm:grid-cols-[112px_1fr] sm:p-6">
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex h-30 w-26 items-center justify-center overflow-hidden rounded-2xl border-2 border-border-strong bg-surface-subtle shadow-inner">
            <ProtectedImage
              fileId={license.holder?.photoFileId}
              alt={primaryName}
              className="h-full w-full object-cover"
            />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/25 bg-teal-500/10 px-3 py-1 font-mono-code text-[11px] font-bold text-teal-700 dark:text-teal-300">
            <Globe className="h-3 w-3" />
            IDP
          </span>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-3">
            <div>
              <p className="text-lg font-extrabold text-fg">{primaryName}</p>
              {secondaryName ? (
                <p
                  dir={language === 'ar' ? 'ltr' : 'rtl'}
                  className="text-start text-xs font-semibold text-fg-secondary"
                >
                  {secondaryName}
                </p>
              ) : null}
              <p dir="ltr" className="mt-0.5 text-start font-mono-code text-xs text-fg-muted">
                {license.holder?.nationalId}
              </p>
            </div>
            <div className="text-end">
              <p className="text-xs text-fg-muted">{t('services:licenses.intlNumber')}</p>
              <p dir="ltr" className="font-mono-code text-lg font-black text-teal-700 dark:text-teal-400">
                #{license.internationalLicenseNumber}
              </p>
            </div>
          </div>

          <dl className="grid gap-3.5 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
              <dt className="text-fg-muted">
                {t('services:licenses.localRefNumber').replace(/\s*#$/, '')}
              </dt>
              <dd dir="ltr" className="mt-0.5 text-start font-mono-code font-bold text-fg">
                #{license.localLicenseNumber || '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
              <dt className="text-fg-muted">{t('services:licenses.issueDate')}</dt>
              <dd className="mt-0.5 font-semibold text-fg">
                {formatCairoDate(license.issueDate, language)}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
              <dt className="text-fg-muted">{t('services:licenses.expiryDate')}</dt>
              <dd className="mt-0.5 font-semibold text-fg">
                {formatCairoDate(license.expirationDate, language)}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
              <dt className="text-fg-muted">{t('services:licenses.driverNumber')}</dt>
              <dd dir="ltr" className="mt-0.5 text-start font-mono-code font-semibold text-fg">
                #{license.driverNumber || '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-2.5 sm:col-span-2">
              <dt className="text-fg-muted">{t('services:licenses.conditions')}</dt>
              <dd className="mt-0.5 font-semibold text-fg">{license.notes || '—'}</dd>
            </div>
          </dl>
        </div>
      </div>

      {footer ? (
        <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle bg-surface-subtle/60 px-5 py-3.5">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
