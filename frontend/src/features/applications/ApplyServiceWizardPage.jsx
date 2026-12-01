import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileCheck2, Receipt, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { VehicleIllustration } from '../../components/data-display/VehicleIllustration.jsx';
import { FileDropzone } from '../../components/forms/FileDropzone.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';

const LICENSE_SELECTOR_SERVICES = new Set([
  'RENEW_LICENSE',
  'REPLACE_LOST_LICENSE',
  'REPLACE_DAMAGED_LICENSE',
  'NEW_INTERNATIONAL_LICENSE',
]);

const OPTIONAL_DOC_MAP = {
  REPLACE_LOST_LICENSE: ['police_report'],
  REPLACE_DAMAGED_LICENSE: ['damaged_license_photo'],
};

export function ApplyServiceWizardPage() {
  const { serviceCode } = useParams();
  const [searchParams] = useSearchParams();
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const initialLicenseId = searchParams.get('licenseId') || '';
  const initialDetentionId = searchParams.get('detentionId') || '';

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedLicenseId, setSelectedLicenseId] = useState(initialLicenseId);
  const [selectedDetentionId, setSelectedDetentionId] = useState(initialDetentionId);
  const [selectedDocs, setSelectedDocs] = useState({});
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const isNewLocal = serviceCode === 'NEW_LOCAL_LICENSE';
  const needsSourceLicense = LICENSE_SELECTOR_SERVICES.has(serviceCode);
  const needsDetention = serviceCode === 'RELEASE_DETAINED_LICENSE';
  const requiredDocTypes = useMemo(
    () => (isNewLocal ? ['national_id_copy', 'training_certificate'] : []),
    [isNewLocal]
  );
  const optionalDocTypes = useMemo(() => OPTIONAL_DOC_MAP[serviceCode] || [], [serviceCode]);
  const displayedDocTypes = requiredDocTypes.length > 0 ? requiredDocTypes : optionalDocTypes;

  const servicesQuery = useQuery({
    queryKey: ['public', 'services'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_SERVICES),
  });

  const classesQuery = useQuery({
    queryKey: ['public', 'license-classes'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_LICENSE_CLASSES),
    enabled: isNewLocal,
  });

  const licensesQuery = useQuery({
    queryKey: ['me', 'licenses'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_LICENSES),
    enabled: needsSourceLicense,
  });

  const detentionsQuery = useQuery({
    queryKey: ['me', 'detentions'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_DETENTIONS),
    enabled: needsDetention,
  });

  const docsQuery = useQuery({
    queryKey: ['me', 'documents'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_DOCUMENTS),
  });

  const classes = useMemo(() => classesQuery.data?.data || [], [classesQuery.data]);
  const myLicenses = useMemo(() => licensesQuery.data?.data || [], [licensesQuery.data]);
  const myOpenDetentions = useMemo(
    () => (detentionsQuery.data?.data || []).filter((d) => !d.isReleased),
    [detentionsQuery.data]
  );
  const docs = useMemo(() => docsQuery.data?.data || [], [docsQuery.data]);

  useEffect(() => {
    if (isNewLocal && !selectedClassId && classes.length > 0) {
      const class3 = classes.find((c) => c.code === 3) || classes[0];
      setSelectedClassId(class3.id);
    }
  }, [isNewLocal, classes, selectedClassId]);

  useEffect(() => {
    if (needsSourceLicense && !selectedLicenseId && myLicenses.length > 0) {
      const candidate =
        serviceCode === 'NEW_INTERNATIONAL_LICENSE'
          ? myLicenses.find((l) => l.isActive && l.licenseClass?.isInternationalEligible) ||
            myLicenses[0]
          : myLicenses.find((l) => l.isActive) || myLicenses[0];
      if (candidate) setSelectedLicenseId(candidate.id);
    }
  }, [needsSourceLicense, selectedLicenseId, myLicenses, serviceCode]);

  useEffect(() => {
    if (needsDetention && !selectedDetentionId && myOpenDetentions.length > 0) {
      setSelectedDetentionId(myOpenDetentions[0].id);
    }
  }, [needsDetention, selectedDetentionId, myOpenDetentions]);

  useEffect(() => {
    if (docs.length > 0 && displayedDocTypes.length > 0) {
      setSelectedDocs((prev) => {
        const next = { ...prev };
        for (const docType of displayedDocTypes) {
          if (!next[docType]) {
            const match = docs.find((d) => d.type === docType && d.status !== 'rejected');
            if (match) next[docType] = match.id;
          }
        }
        return next;
      });
    }
  }, [docs, displayedDocTypes]);

  const eligibilityReady =
    (isNewLocal && Boolean(selectedClassId)) ||
    (needsSourceLicense && Boolean(selectedLicenseId)) ||
    (needsDetention && Boolean(selectedDetentionId));

  const eligibilityQuery = useQuery({
    queryKey: [
      'me',
      'eligibility',
      serviceCode,
      selectedClassId,
      selectedLicenseId,
      selectedDetentionId,
    ],
    queryFn: () =>
      apiRequest(API_ENDPOINTS.ME_ELIGIBILITY, {
        method: 'POST',
        body: {
          type: serviceCode,
          licenseClassId: isNewLocal ? selectedClassId : undefined,
          sourceLicenseId: needsSourceLicense ? selectedLicenseId : undefined,
          detentionId: needsDetention ? selectedDetentionId : undefined,
        },
      }),
    enabled: eligibilityReady,
  });

  const uploadDocMutation = useMutation({
    mutationFn: ({ type, file }) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', type);
      return apiRequest(API_ENDPOINTS.ME_DOCUMENTS, { method: 'POST', body: fd });
    },
    onSuccess: (res, variables) => {
      setSelectedDocs((prev) => ({ ...prev, [variables.type]: res.data.id }));
      queryClient.invalidateQueries({ queryKey: ['me', 'documents'] });
    },
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.ME_APPLICATIONS, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          type: serviceCode,
          licenseClassId: isNewLocal ? selectedClassId : undefined,
          sourceLicenseId: needsSourceLicense ? selectedLicenseId : undefined,
          detentionId: needsDetention ? selectedDetentionId : undefined,
          documentIds: Object.values(selectedDocs).filter(Boolean),
        },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      if (res.data.pendingPaymentId) {
        navigate(`/portal/payments/${res.data.pendingPaymentId}/checkout`, { replace: true });
      } else {
        navigate(`/portal/applications/${res.data.application.id}`, { replace: true });
      }
    },
  });

  if (
    servicesQuery.isLoading ||
    docsQuery.isLoading ||
    (isNewLocal && classesQuery.isLoading) ||
    (needsSourceLicense && licensesQuery.isLoading) ||
    (needsDetention && detentionsQuery.isLoading)
  ) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (classesQuery.isError) {
    return <ErrorState error={classesQuery.error} onRetry={classesQuery.refetch} />;
  }

  const serviceInfo = (servicesQuery.data?.data || []).find((s) => s.code === serviceCode);
  const eligibility = eligibilityQuery.data?.data;
  const allRequiredDocsAttached = requiredDocTypes.every((type) => Boolean(selectedDocs[type]));

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.services')}
        EyebrowIcon={Sparkles}
        title={
          serviceInfo ? pickLocalized(serviceInfo.title, language) : t('services:wizard.title')
        }
        subtitle={serviceInfo ? pickLocalized(serviceInfo.description, language) : ''}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.services'), to: '/portal/services' },
          {
            label: serviceInfo
              ? pickLocalized(serviceInfo.title, language)
              : t('services:wizard.title'),
          },
        ]}
        image="/images/hero-boulevard.jpg"
      />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left/Start Steps Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Step 1: Selection & Live Eligibility */}
          <Card>
            <CardHeader title={t('services:wizard.step1')} />
            <CardBody className="space-y-5">
              {isNewLocal ? (
                <div className="space-y-4">
                  <label className="block text-sm font-bold text-fg">
                    {t('services:wizard.selectClass')}
                  </label>

                  {/* Visual Vehicle Class Selector Grid */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {classes.map((cls) => {
                      const isSelected = cls.id === selectedClassId;
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => setSelectedClassId(cls.id)}
                          className={`group flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-start transition-all ${
                            isSelected
                              ? 'border-brand bg-status-danger-bg/40 ring-2 ring-brand/25'
                              : 'border-border-subtle bg-surface hover:border-brand/45'
                          }`}
                        >
                          <div className="h-14 w-24 shrink-0 rounded-xl bg-surface-subtle p-1">
                            <VehicleIllustration code={cls.code} studio={false} className="h-full w-full" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-fg">
                              {pickLocalized(cls.name, language)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-fg-muted">
                              {t('services:catalog.minAge', { age: cls.minimumAge })}
                            </p>
                            <p className="mt-0.5 text-xs font-extrabold text-brand">
                              <MoneyDisplay piasters={cls.feePiasters} />
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <Select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {pickLocalized(cls.name, language)}
                      </option>
                    ))}
                  </Select>
                </div>
              ) : needsSourceLicense ? (
                myLicenses.length === 0 ? (
                  <Alert tone="warning">{t('services:wizard.noLicensesFound')}</Alert>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-fg">
                      {t('services:wizard.selectSourceLicense')}
                    </label>
                    <Select
                      value={selectedLicenseId}
                      onChange={(e) => setSelectedLicenseId(e.target.value)}
                    >
                      {myLicenses.map((lic) => (
                        <option key={lic.id} value={lic.id}>
                          #{lic.licenseNumber} — {pickLocalized(lic.licenseClass?.name, language)} (
                          {formatCairoDate(lic.expirationDate, language)}) [
                          {t(`services:licenses.derivedStatuses.${lic.derivedStatus}`)}]
                        </option>
                      ))}
                    </Select>
                  </div>
                )
              ) : needsDetention ? (
                myOpenDetentions.length === 0 ? (
                  <Alert tone="info">{t('services:wizard.noDetentionsFound')}</Alert>
                ) : (
                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-fg">
                      {t('services:wizard.selectDetention')}
                    </label>
                    <Select
                      value={selectedDetentionId}
                      onChange={(e) => setSelectedDetentionId(e.target.value)}
                    >
                      {myOpenDetentions.map((det) => (
                        <option key={det.id} value={det.id}>
                          #{det.detentionNumber} ({t('services:licenses.licenseNumber')} #
                          {det.licenseNumber}) — {det.reason}
                        </option>
                      ))}
                    </Select>
                  </div>
                )
              ) : null}

              {eligibility?.willSupersedeActiveInternational ? (
                <Alert tone="warning">{t('services:wizard.supersedeWarning')}</Alert>
              ) : null}

              {eligibilityQuery.isLoading ? (
                <p className="text-xs text-fg-muted">{t('services:wizard.checkingEligibility')}</p>
              ) : eligibility ? (
                eligibility.eligible ? (
                  <Alert tone="success" title={t('services:wizard.eligibleBanner')} />
                ) : (
                  <Alert tone="danger" title={t('services:wizard.notEligibleBanner')}>
                    <ul className="mt-1.5 list-disc ps-4 text-xs">
                      {(eligibility.reasons || []).map((r, idx) => (
                        <li key={idx}>
                          {r.code === 'AGE_BELOW_MINIMUM'
                            ? t('services:wizard.ageBelowDetail', r.meta)
                            : r.code === 'DUPLICATE_OPEN_APPLICATION'
                            ? t('services:wizard.duplicateAppDetail', {
                                number: r.meta?.existingApplicationNumber,
                              })
                            : t(`errors:${r.code}`)}
                        </li>
                      ))}
                    </ul>
                  </Alert>
                )
              ) : null}
            </CardBody>
          </Card>

          {/* Step 2: Documents */}
          <Card>
            <CardHeader title={t('services:wizard.step2')} />
            <CardBody className="space-y-5">
              {displayedDocTypes.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('services:wizard.noDocsRequired')}</p>
              ) : (
                <>
                  <p className="text-sm text-fg-secondary">
                    {requiredDocTypes.length > 0
                      ? t('services:wizard.docsPrompt')
                      : t('services:wizard.optionalDocsPrompt')}
                  </p>

                  {uploadDocMutation.isError ? (
                    <Alert tone="danger">{t(`errors:${uploadDocMutation.error.code}`)}</Alert>
                  ) : null}

                  {displayedDocTypes.map((docType) => {
                    const matchingDocs = docs.filter(
                      (d) => d.type === docType && d.status !== 'rejected'
                    );
                    const selectedId = selectedDocs[docType] || '';

                    return (
                      <div
                        key={docType}
                        className="space-y-3 rounded-2xl border border-border-subtle bg-surface-subtle/50 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-bold text-fg">
                            <FileCheck2 className="h-4 w-4 text-brand" />
                            {t(`documents.types.${docType}`)}
                          </span>
                          {selectedId ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-status-success-fg">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {t('services:wizard.attached')}
                            </span>
                          ) : null}
                        </div>

                        {matchingDocs.length > 0 ? (
                          <Select
                            value={selectedId}
                            onChange={(e) =>
                              setSelectedDocs((prev) => ({ ...prev, [docType]: e.target.value }))
                            }
                          >
                            <option value="">—</option>
                            {matchingDocs.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.file?.originalName} ({t(`status.${d.status}`)})
                              </option>
                            ))}
                          </Select>
                        ) : null}

                        <FileDropzone
                          hint={`${t('services:wizard.uploadMissing')} — ${t('documents.uploadHint')}`}
                          disabled={uploadDocMutation.isPending}
                          onFileSelected={(file) =>
                            uploadDocMutation.mutate({ type: docType, file })
                          }
                        />
                      </div>
                    );
                  })}
                </>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right/End Sticky Summary Column */}
        <div className="lg:sticky lg:top-22 lg:col-span-4">
          <div className="space-y-5 rounded-2xl border border-border-subtle bg-surface-subtle p-6 text-fg shadow-md dark:border-white/10 dark:bg-[#081529] dark:text-white dark:shadow-xl">
            <div className="flex items-center gap-2.5 border-b border-border-subtle pb-4 dark:border-white/10">
              <Receipt className="h-5 w-5 text-brand dark:text-rose-400" />
              <h2 className="text-base font-bold text-fg dark:text-white">
                {t('services:wizard.step3')}
              </h2>
            </div>

            {submitMutation.isError ? (
              <Alert tone="danger">{t(`errors:${submitMutation.error.code}`)}</Alert>
            ) : null}

            <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4 text-sm dark:border-white/10 dark:bg-white/5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-fg-secondary dark:text-slate-300">
                  {t('services:wizard.summaryAppFee')}
                </span>
                <MoneyDisplay
                  piasters={eligibility?.estimatedFees?.applicationFeePiasters || 0}
                  className="font-extrabold text-brand dark:text-amber-300"
                />
              </div>
              {(eligibility?.estimatedFees?.fineFeesPiasters || 0) > 0 ? (
                <div className="flex items-center justify-between gap-2 font-semibold text-status-danger-fg dark:text-rose-300">
                  <span className="text-xs">{t('services:wizard.summaryFineFee')}</span>
                  <MoneyDisplay piasters={eligibility.estimatedFees.fineFeesPiasters} />
                </div>
              ) : null}
              {(eligibility?.estimatedFees?.classFeePiasters || 0) > 0 ? (
                <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-xs text-fg-muted dark:border-white/10 dark:text-slate-400">
                  <span>{t('services:wizard.summaryClassFee')}</span>
                  <MoneyDisplay piasters={eligibility.estimatedFees.classFeePiasters} />
                </div>
              ) : null}
            </div>

            <Button
              size="lg"
              className="w-full"
              disabled={!eligibility?.eligible || !allRequiredDocsAttached}
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate()}
            >
              {t('services:wizard.submitAndPay')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
