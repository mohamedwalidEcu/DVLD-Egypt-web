import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ProtectedImage } from '../../components/data-display/ProtectedImage.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { VehicleIllustration } from '../../components/data-display/VehicleIllustration.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized, pickPersonDisplayName } from '../../lib/formatters/localizedField.js';

export function LicensePreviewCard({ license, footer = null }) {
  const { t } = useTranslation();
  const { language } = useLocale();

  return (
    <div className="print-avoid-break overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-md">
      {/* Official Dark-Navy & Crimson Driving License Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#081529] via-[#102648] to-[#881337] px-5 py-3.5 text-white rtl:bg-gradient-to-l">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-amber-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <span className="block text-xs font-extrabold tracking-wide text-white sm:text-sm">
              {t('services:licenses.cardHeader')}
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
              alt={license.holder?.fullName || ''}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="h-10 w-24">
            <VehicleIllustration
              code={license.licenseClass?.code || 3}
              studio={false}
              className="h-full w-full"
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-3">
            <div>
              <p className="text-lg font-extrabold text-fg">
                {pickPersonDisplayName(license.holder, language) || '—'}
              </p>
              <p dir="ltr" className="text-start font-mono-code text-xs text-fg-muted">
                {license.holder?.nationalId}
              </p>
            </div>
            <div className="text-end">
              <p className="text-xs text-fg-muted">{t('services:licenses.licenseNumber')}</p>
              <p dir="ltr" className="font-mono-code text-lg font-black text-brand">
                #{license.licenseNumber}
              </p>
            </div>
          </div>

          <dl className="grid gap-3.5 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
              <dt className="text-fg-muted">{t('services:licenses.classLabel')}</dt>
              <dd className="mt-0.5 font-bold text-fg">
                {pickLocalized(license.licenseClass?.name, language)}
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
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
              <dt className="text-fg-muted">{t('services:licenses.paidClassFee')}</dt>
              <dd className="mt-0.5 font-semibold text-fg">
                <MoneyDisplay piasters={license.paidFeesPiasters} />
              </dd>
            </div>
            <div className="rounded-xl bg-surface-subtle/70 p-2.5">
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
