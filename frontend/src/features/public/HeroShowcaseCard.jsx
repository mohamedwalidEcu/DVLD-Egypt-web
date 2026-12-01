import { Bike, Car, CheckCircle2, Globe, QrCode, Repeat, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const SHOWCASE_VARIANTS = {
  car: {
    Icon: Car,
    licenseNo: '100428',
    driverNo: '20115',
    classKey: 'public:hero.showcase.sampleClassCar',
    validityKey: 'public:hero.showcase.validUntil',
    accentBg: 'from-[#be123c] via-[#9f1239] to-[#0f213d]',
  },
  moto: {
    Icon: Bike,
    licenseNo: '100891',
    driverNo: '20402',
    classKey: 'public:hero.showcase.sampleClassMoto',
    validityKey: 'public:hero.showcase.validUntil',
    accentBg: 'from-[#0f294a] via-[#1e3a5f] to-[#09172e]',
  },
  intl: {
    Icon: Globe,
    licenseNo: 'INT-70019',
    driverNo: '20115',
    classKey: 'public:hero.showcase.sampleClassIntl',
    validityKey: 'public:hero.showcase.validIntl',
    accentBg: 'from-[#b45309] via-[#92400e] to-[#0f213d]',
  },
};

export function HeroShowcaseCard() {
  const { t } = useTranslation();
  const [variant, setVariant] = useState('car');
  const [showBack, setShowBack] = useState(false);

  const active = SHOWCASE_VARIANTS[variant];
  const VehicleIcon = active.Icon;

  return (
    <div className="relative mx-auto w-full max-w-md">
      {/* Ambient decorative glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-rose-500/25 via-amber-400/15 to-sky-400/10 blur-2xl"
      />

      <div className="relative rounded-2xl border border-border-subtle bg-surface/95 p-4 text-fg shadow-xl backdrop-blur-md dark:border-white/15 dark:bg-[#0c1d36]/90 dark:text-white dark:shadow-2xl">
        {/* Top Interactive Switcher Bar */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'car', label: t('public:hero.showcase.carTab') },
              { id: 'moto', label: t('public:hero.showcase.motoTab') },
              { id: 'intl', label: t('public:hero.showcase.intlTab') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setVariant(tab.id);
                  setShowBack(false);
                }}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                  variant === tab.id
                    ? 'bg-brand text-white shadow-sm'
                    : 'bg-surface-subtle text-fg-secondary hover:text-fg dark:bg-white/8 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={showBack}
            onClick={() => setShowBack((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1 text-xs font-medium text-fg-secondary transition-colors hover:border-brand hover:text-fg dark:border-white/15 dark:bg-white/8 dark:text-slate-200 dark:hover:border-rose-400 dark:hover:text-white"
          >
            <Repeat className="h-3.5 w-3.5 text-brand dark:text-rose-400" />
            {showBack ? t('public:hero.showcase.frontBtn') : t('public:hero.showcase.flipBtn')}
          </button>
        </div>

        {/* License Visual Card */}
        {!showBack ? (
          <div
            className={`relative overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br ${active.accentBg} p-5 text-white shadow-lg transition-all duration-300`}
          >
            {/* Subtle geometric vector watermark */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute end-0 top-0 h-44 w-44 opacity-15 rtl:-scale-x-100"
              viewBox="0 0 120 120"
              fill="none"
            >
              <circle cx="90" cy="30" r="46" stroke="currentColor" strokeWidth="2" />
              <circle
                cx="90"
                cy="30"
                r="30"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <path d="M40 90 L110 20" stroke="currentColor" strokeWidth="1.5" />
            </svg>

            <div className="relative flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  {t('brand.shortTitle')}
                </p>
                <p className="mt-0.5 text-sm font-bold text-white">
                  {t('public:hero.showcase.title')}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                {t('status.verified')}
              </span>
            </div>

            <div className="relative mt-5 flex items-center gap-4">
              <div className="flex h-15 w-15 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 shadow-inner backdrop-blur-xs">
                <VehicleIcon className="h-7 w-7 text-white" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold text-white">
                  {t('public:hero.showcase.sampleHolder')}
                </p>
                <p className="truncate text-xs text-white/85">{t(active.classKey)}</p>
                <p dir="ltr" className="mt-1 text-start font-mono-code text-xs text-amber-200">
                  #{active.licenseNo} · {t('services:licenses.driverNumber')} #{active.driverNo}
                </p>
              </div>
            </div>

            <div className="relative mt-5 flex items-center justify-between border-t border-white/20 pt-3 text-[11px] text-white/85">
              <span>{t('public:hero.showcase.cairoUnit')}</span>
              <span className="font-bold text-amber-200">{t(active.validityKey)}</span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border-subtle bg-surface-subtle p-5 transition-all duration-300 dark:border-white/15 dark:bg-[#081529]">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3 dark:border-white/10">
              <span className="text-xs font-bold text-fg dark:text-white">
                {t('public:hero.showcase.testsCompleted')}
              </span>
              <QrCode className="h-5 w-5 text-brand dark:text-rose-400" />
            </div>
            <div className="mt-3.5 space-y-2.5">
              {[
                { label: t('public:hero.showcase.vision'), badge: t('admin:examiner.pass') },
                { label: t('public:hero.showcase.written'), badge: '88 / 100' },
                { label: t('public:hero.showcase.practical'), badge: t('admin:examiner.pass') },
              ].map((step) => (
                <div
                  key={step.label}
                  className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs dark:border-white/10 dark:bg-white/5"
                >
                  <span className="flex items-center gap-2 font-medium text-fg dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-status-success-fg dark:text-emerald-400" />
                    {step.label}
                  </span>
                  <span className="rounded-full bg-status-success-bg px-2.5 py-0.5 font-semibold text-status-success-fg dark:bg-emerald-500/20 dark:text-emerald-300">
                    {step.badge}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
