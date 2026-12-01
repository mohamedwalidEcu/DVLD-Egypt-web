import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { MoneyDisplay } from '../../components/forms/MoneyDisplay.jsx';
import { NationalIdInput } from '../../components/forms/NationalIdInput.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { PERMISSIONS } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDate } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { CreatePersonModal } from '../people/CreatePersonModal.jsx';

export function CounterIntakePage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canCreatePerson = hasPermission(PERMISSIONS.PEOPLE_CREATE);
  const canCollectCash = hasPermission(PERMISSIONS.PAYMENTS_COLLECT_CASH);

  const [nidInput, setNidInput] = useState('');
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [lookupError, setLookupError] = useState(null);
  const [lookupNotFound, setLookupNotFound] = useState(false);
  const [createPersonOpen, setCreatePersonOpen] = useState(false);

  const [serviceType, setServiceType] = useState('NEW_LOCAL_LICENSE');
  const [licenseClassId, setLicenseClassId] = useState('');
  const [sourceLicenseId, setSourceLicenseId] = useState('');
  const [collectCashNow, setCollectCashNow] = useState(canCollectCash);
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const servicesQuery = useQuery({
    queryKey: ['public', 'services'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_SERVICES),
  });

  const classesQuery = useQuery({
    queryKey: ['public', 'license-classes'],
    queryFn: () => apiRequest(API_ENDPOINTS.PUBLIC_LICENSE_CLASSES),
  });

  const isNewLocal = serviceType === 'NEW_LOCAL_LICENSE';
  const personLicensesQuery = useQuery({
    queryKey: ['licenses', 'person', selectedPerson?.id],
    queryFn: () =>
      apiRequest(`${API_ENDPOINTS.LICENSES}?personId=${encodeURIComponent(selectedPerson.id)}`),
    enabled: Boolean(selectedPerson?.id && !isNewLocal),
  });

  const lookupMutation = useMutation({
    mutationFn: (nid) =>
      apiRequest(`${API_ENDPOINTS.PEOPLE_LOOKUP}?nationalId=${encodeURIComponent(nid)}`),
    onSuccess: (res) => {
      setSelectedPerson(res.data);
      setSourceLicenseId('');
      setLookupNotFound(false);
      setLookupError(null);
      setIdempotencyKey(crypto.randomUUID());
    },
    onError: (err) => {
      setSelectedPerson(null);
      if (err.code === 'NOT_FOUND') {
        setLookupNotFound(true);
        setLookupError(null);
      } else {
        setLookupNotFound(false);
        setLookupError(err);
      }
    },
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest(API_ENDPOINTS.APPLICATIONS, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: {
          applicantPersonId: selectedPerson.id,
          type: serviceType,
          licenseClassId: isNewLocal ? licenseClassId : undefined,
          sourceLicenseId: !isNewLocal ? sourceLicenseId : undefined,
          collectCashNow: canCollectCash ? collectCashNow : false,
          notes: notes.trim() || undefined,
        },
      }),
    onSuccess: (res) => {
      navigate(`/admin/applications/${res.data.application.id}`);
    },
  });

  const classes = classesQuery.data?.data || [];
  const services = (servicesQuery.data?.data || []).filter((s) => s.code !== 'RETAKE_TEST');
  const activeService = services.find((s) => s.code === serviceType);
  const selectedClass = classes.find((c) => c.id === licenseClassId);
  const personLicenses = (personLicensesQuery.data?.data || []).filter((lic) =>
    serviceType === 'RELEASE_DETAINED_LICENSE' ? lic.isDetained : lic.isActive
  );

  const handleLookup = (e) => {
    e.preventDefault();
    if (nidInput.length !== 14) return;
    lookupMutation.mutate(nidInput);
  };

  const canSubmit =
    Boolean(selectedPerson) && (isNewLocal ? Boolean(licenseClassId) : Boolean(sourceLicenseId));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-fg">{t('admin:applications.intakeTitle')}</h1>
        </div>
        <Link to="/admin/applications">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
            {t('actions.back')}
          </Button>
        </Link>
      </div>

      {/* Step 1: Lookup Person */}
      <Card>
        <CardHeader title={t('admin:applications.intakeStep1')} />
        <CardBody className="space-y-4">
          <form onSubmit={handleLookup} className="flex flex-wrap items-start gap-3">
            <div className="w-full max-w-sm">
              <NationalIdInput
                placeholder={t('admin:users.createModal.lookupNidPlaceholder')}
                value={nidInput}
                onChange={(e) => {
                  setNidInput(e.target.value);
                  setLookupNotFound(false);
                  setLookupError(null);
                }}
              />
            </div>
            <Button
              type="submit"
              disabled={nidInput.length !== 14}
              loading={lookupMutation.isPending}
            >
              <Search className="h-4 w-4" />
              {t('admin:users.createModal.lookupButton')}
            </Button>
          </form>

          {lookupError ? (
            <Alert tone="danger">{t(`errors:${lookupError.code}`)}</Alert>
          ) : null}

          {lookupNotFound ? (
            <Alert tone="warning" title={t('admin:users.createModal.personNotFound')}>
              {canCreatePerson ? (
                <div className="mt-3">
                  <Button size="sm" onClick={() => setCreatePersonOpen(true)}>
                    <UserPlus className="h-4 w-4" />
                    {t('admin:users.createModal.createPersonToggle')}
                  </Button>
                </div>
              ) : null}
            </Alert>
          ) : null}

          {selectedPerson ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-status-success-fg/30 bg-status-success-bg/40 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-status-success-fg" />
                <div>
                  <p className="text-xs text-fg-secondary">
                    {t('admin:users.createModal.personFound')}
                  </p>
                  <p className="font-semibold text-fg">{selectedPerson.fullName}</p>
                  <p dir="ltr" className="text-xs font-mono-code text-fg-muted text-start">
                    #{selectedPerson.personNumber} · {selectedPerson.nationalId} ·{' '}
                    {selectedPerson.phone}
                  </p>
                </div>
              </div>
              <StatusBadge
                status={
                  selectedPerson.identityVerification?.status === 'verified'
                    ? 'verified'
                    : 'unverified'
                }
                label={
                  selectedPerson.identityVerification?.status === 'verified'
                    ? t('admin:people.identityVerifiedBadge')
                    : t('status.unverified')
                }
              />
            </div>
          ) : null}
        </CardBody>
      </Card>

      {/* Step 2: Select Service & License Class / Source License */}
      <Card>
        <CardHeader title={t('admin:applications.intakeStep2')} />
        <CardBody className="space-y-4">
          {classesQuery.isLoading || servicesQuery.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-fg">
                  {t('services:myApps.service')}
                </label>
                <Select
                  value={serviceType}
                  onChange={(e) => {
                    setServiceType(e.target.value);
                    setSourceLicenseId('');
                    setIdempotencyKey(crypto.randomUUID());
                  }}
                >
                  {services.map((srv) => (
                    <option key={srv.id} value={srv.code}>
                      {pickLocalized(srv.title, language)}
                    </option>
                  ))}
                </Select>
                {activeService ? (
                  <p className="text-xs text-brand">
                    {t('services:catalog.feeLabel')}:{' '}
                    <MoneyDisplay piasters={activeService.feePiasters} />
                  </p>
                ) : null}
              </div>

              {isNewLocal ? (
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-fg">
                    {t('services:wizard.selectClass')}
                  </label>
                  <Select
                    value={licenseClassId}
                    onChange={(e) => {
                      setLicenseClassId(e.target.value);
                      setIdempotencyKey(crypto.randomUUID());
                    }}
                  >
                    <option value="">—</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {pickLocalized(cls.name, language)} —{' '}
                        {t('services:catalog.minAge', { age: cls.minimumAge })}
                      </option>
                    ))}
                  </Select>
                  {selectedClass ? (
                    <p className="text-xs text-fg-muted">
                      {t('services:catalog.validity', { years: selectedClass.validityYears })} ·{' '}
                      {t('services:catalog.classFeeLabel')}:{' '}
                      <MoneyDisplay piasters={selectedClass.feePiasters} />
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-fg">
                    {t('services:wizard.selectSourceLicense')}
                  </label>
                  <Select
                    value={sourceLicenseId}
                    disabled={!selectedPerson || personLicensesQuery.isLoading}
                    onChange={(e) => {
                      setSourceLicenseId(e.target.value);
                      setIdempotencyKey(crypto.randomUUID());
                    }}
                  >
                    <option value="">—</option>
                    {personLicenses.map((lic) => (
                      <option key={lic.id} value={lic.id}>
                        #{lic.licenseNumber} — {pickLocalized(lic.licenseClass?.name, language)} (
                        {formatCairoDate(lic.expirationDate, language)})
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Step 3: Cash Collection & Submit */}
      <Card>
        <CardHeader title={t('admin:applications.intakeStep3')} />
        <CardBody className="space-y-4">
          {activeService ? (
            <div className="space-y-2 rounded-xl border border-border-subtle bg-surface-subtle p-4 text-sm">
              <div className="flex items-center justify-between">
                <span>{t('services:wizard.summaryAppFee')}</span>
                <span className="font-bold text-brand">
                  <MoneyDisplay piasters={activeService.feePiasters} />
                </span>
              </div>
              {isNewLocal && selectedClass ? (
                <div className="flex items-center justify-between text-fg-secondary">
                  <span>{t('services:wizard.summaryClassFee')}</span>
                  <MoneyDisplay piasters={selectedClass.feePiasters} />
                </div>
              ) : null}
            </div>
          ) : null}

          {canCollectCash ? (
            <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-fg">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
                checked={collectCashNow}
                onChange={(e) => {
                  setCollectCashNow(e.target.checked);
                  setIdempotencyKey(crypto.randomUUID());
                }}
              />
              <span>{t('admin:applications.collectCashNow')}</span>
            </label>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="counter-notes" className="block text-sm font-medium text-fg">
              {t('admin:applications.internalNotes')}
            </label>
            <Input
              id="counter-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {submitMutation.isError ? (
            <Alert tone="danger" title={t(`errors:${submitMutation.error.code}`)}>
              {submitMutation.error.details ? (
                <ul className="mt-2 list-disc space-y-1 ps-5 text-xs">
                  {submitMutation.error.details.map((d, idx) => (
                    <li key={idx}>
                      {d.code === 'AGE_BELOW_MINIMUM'
                        ? t('services:wizard.ageBelowDetail', {
                            applicantAge: d.applicantAge,
                            minimumAge: d.minimumAge,
                          })
                        : d.code === 'DUPLICATE_OPEN_APPLICATION'
                        ? t('services:wizard.duplicateAppDetail', {
                            number: d.existingApplicationNumber,
                          })
                        : d.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Alert>
          ) : null}

          <div className="flex justify-end">
            <Button
              disabled={!canSubmit}
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate()}
            >
              {t('admin:applications.submitCounterApp')}
            </Button>
          </div>
        </CardBody>
      </Card>

      {createPersonOpen ? (
        <CreatePersonModal
          open={createPersonOpen}
          onClose={() => setCreatePersonOpen(false)}
          language={language}
          initialNationalId={nidInput}
          onCreated={(res) => {
            setSelectedPerson(res.data);
            setLookupNotFound(false);
            setCreatePersonOpen(false);
            setIdempotencyKey(crypto.randomUUID());
          }}
        />
      ) : null}
    </div>
  );
}
