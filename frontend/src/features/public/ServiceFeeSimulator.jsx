import { ArrowRight, Calculator, CheckCircle2, Receipt, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';

const SIMULATABLE_CODES = [
  'NEW_LOCAL_LICENSE',
  'RENEW_LICENSE',
  'REPLACE_LOST_LICENSE',
  'REPLACE_DAMAGED_LICENSE',
  'NEW_INTERNATIONAL_LICENSE',
];

export function ServiceFeeSimulator({ services = [], classes = [], testTypes = [] }) {
  const { t } = useTranslation();
  const { language } = useLocale();
  const user = useAuthStore((s) => s.user);

  const [serviceCode, setServiceCode] = useState('NEW_LOCAL_LICENSE');
  const [selectedClassCode, setSelectedClassCode] = useState(3);
  const [age, setAge] = useState(21);

  const simulatableServices = useMemo(
    () => services.filter((s) => SIMULATABLE_CODES.includes(s.code)),
    [services]
  );

  const activeService =
    simulatableServices.find((s) => s.code === serviceCode) || simulatableServices[0];
  const activeClass =
    classes.find((c) => Number(c.code) === Number(selectedClassCode)) || classes[0];

  const visionFee = testTypes.find((tt) => tt.code === 'VISION')?.feePiasters || 50000;
  const writtenFee = testTypes.find((tt) => tt.code === 'WRITTEN')?.feePiasters || 100000;
  const practicalFee = testTypes.find((tt) => tt.code === 'PRACTICAL')?.feePiasters || 150000;

  const isFirstTime = serviceCode === 'NEW_LOCAL_LICENSE';
  const isRenewal = serviceCode === 'RENEW_LICENSE';
  const isInternational = serviceCode === 'NEW_INTERNATIONAL_LICENSE';

  const submissionFee = activeService?.feePiasters || 0;
  const testsFee = isFirstTime
    ? visionFee + writtenFee + practicalFee
    : isRenewal
    ? visionFee
    : 0;
  const issuanceFee = isFirstTime || isRenewal ? activeClass?.feePiasters || 0 : 0;
  const totalFee = submissionFee + testsFee + issuanceFee;

  const minAge = activeClass?.minimumAge || 18;
  const eligible = !isFirstTime || age >= minAge;

  const ctaPath =
    user?.accountType === ACCOUNT_TYPES.CITIZEN ? `/portal/apply/${serviceCode}` : '/register';

  if (!activeService || classes.length === 0) return null;

  return (
    <section id="calculator" className="scroll-mt-20 border-t border-border-subtle bg-canvas py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-status-danger-bg px-3.5 py-1 text-xs font-bold text-brand">
              <Calculator className="h-3.5 w-3.5" />
              {t('public:simulator.badge')}
            </span>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              {t('public:simulator.title')}
            </h2>
            <p className="mt-1.5 text-sm text-fg-secondary sm:text-base">
              {t('public:simulator.subtitle')}
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Interactive Controls Column */}
          <Card className="lg:col-span-7">
            <CardBody className="space-y-6">
              <div>
                <p className="mb-3 text-sm font-bold text-fg">
                  {t('public:simulator.chooseService')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {simulatableServices.map((srv) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => setServiceCode(srv.code)}
                      className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                        serviceCode === srv.code
                          ? 'border-brand bg-brand text-brand-fg shadow-sm shadow-brand/20'
                          : 'border-border-subtle bg-surface-subtle text-fg-secondary hover:border-brand/50 hover:text-fg'
                      }`}
                    >
                      {pickLocalized(srv.title, language)}
                    </button>
                  ))}
                </div>
              </div>

              {!isInternational ? (
                <div>
                  <label className="mb-2 block text-sm font-bold text-fg">
                    {t('public:simulator.chooseClass')}
                  </label>
                  <Select
                    value={selectedClassCode}
                    onChange={(e) => setSelectedClassCode(Number(e.target.value))}
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.code}>
                        {pickLocalized(cls.name, language)} —{' '}
                        {t('services:catalog.minAge', { age: cls.minimumAge })}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : null}

              {isFirstTime ? (
                <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-subtle/70 p-4">
                  <div className="flex items-center justify-between text-sm font-bold text-fg">
                    <span>{t('public:simulator.ageSlider', { age })}</span>
                    <span className="rounded-md bg-surface px-2.5 py-0.5 text-xs font-semibold text-fg-secondary">
                      {t('services:catalog.minAge', { age: minAge })}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={65}
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-brand"
                  />
                </div>
              ) : null}
            </CardBody>
          </Card>

          {/* Live Breakdown Receipt Column */}
          <div className="flex flex-col justify-between gap-6 rounded-2xl border border-border-subtle bg-surface-subtle p-6 text-fg shadow-lg dark:border-white/10 dark:bg-[#081529] dark:text-white dark:shadow-xl lg:col-span-5">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-border-subtle pb-3.5 dark:border-white/10">
                <span className="inline-flex items-center gap-2 text-sm font-bold text-fg dark:text-white">
                  <Receipt className="h-4 w-4 text-brand dark:text-rose-400" />
                  {t('public:simulator.totalEstimated')}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    eligible
                      ? 'bg-status-success-bg text-status-success-fg dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'bg-status-danger-bg text-status-danger-fg dark:bg-rose-500/25 dark:text-rose-200'
                  }`}
                >
                  {eligible ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {eligible
                      ? t('public:simulator.eligibleNow')
                      : t('public:simulator.notEligibleAge', { min: minAge, age })}
                  </span>
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-fg-secondary dark:text-slate-300">
                    {t('public:simulator.submissionFee')}
                  </span>
                  <MoneyDisplay piasters={submissionFee} className="font-semibold text-fg dark:text-white" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-fg-secondary dark:text-slate-300">
                    {t('public:simulator.testsFees')}
                  </span>
                  {testsFee > 0 ? (
                    <MoneyDisplay piasters={testsFee} className="font-semibold text-fg dark:text-white" />
                  ) : (
                    <span className="text-xs text-fg-muted dark:text-slate-400">
                      {t('public:simulator.noTestsNeeded')}
                    </span>
                  )}
                </div>
                {issuanceFee > 0 ? (
                  <div className="flex items-center justify-between">
                    <span className="text-fg-secondary dark:text-slate-300">
                      {t('public:simulator.issuanceFee')}
                    </span>
                    <MoneyDisplay piasters={issuanceFee} className="font-semibold text-fg dark:text-white" />
                  </div>
                ) : null}

                <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface px-4 py-3.5 pt-3.5 text-base font-bold dark:border-white/10 dark:bg-white/6">
                  <span className="text-fg dark:text-white">{t('public:simulator.totalEstimated')}</span>
                  <MoneyDisplay
                    piasters={totalFee}
                    className="text-xl font-extrabold text-brand dark:text-amber-300"
                  />
                </div>
              </div>
            </div>

            <Link to={ctaPath}>
              <Button className="w-full" size="lg" disabled={!eligible}>
                <span>{t('public:simulator.applyCta')}</span>
                <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
