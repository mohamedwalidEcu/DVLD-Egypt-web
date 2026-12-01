import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Trash2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { DocumentActions } from '../../components/data-display/DocumentActions.jsx';
import { ErrorState } from '../../components/data-display/ErrorState.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { ProtectedImage } from '../../components/data-display/ProtectedImage.jsx';
import { StatusBadge } from '../../components/data-display/StatusBadge.jsx';
import { EgyptianPhoneInput } from '../../components/forms/EgyptianPhoneInput.jsx';
import { FileDropzone } from '../../components/forms/FileDropzone.jsx';
import { FormField } from '../../components/forms/FormField.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { EGYPTIAN_GOVERNORATES } from '../../constants/governorates.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { formatCairoDateTime } from '../../lib/formatters/dates.js';
import { pickLocalized } from '../../lib/formatters/localizedField.js';
import { egyptianPhoneSchema } from '../../lib/validators/commonSchemas.js';
import { normalizeEgyptianMobile } from '../../lib/validators/egyptianPhone.js';
import { useAuthStore } from '../../stores/auth.store.js';

const contactSchema = z.object({
  phone: egyptianPhoneSchema,
  email: z.string().trim().email('validation:email'),
  address: z.object({
    governorateCode: z.string().min(2, 'validation:required'),
    city: z.string().trim().min(2, 'validation:required'),
    line: z.string().trim().min(3, 'validation:required'),
  }),
  nameEnFirst: z.string().trim().optional(),
  nameEnSecond: z.string().trim().optional(),
  nameEnThird: z.string().trim().optional(),
  nameEnLast: z.string().trim().optional(),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'validation:required'),
    newPassword: z
      .string()
      .min(8, 'validation:PASSWORD_MIN_8')
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), 'validation:PASSWORD_LETTER_DIGIT_REQUIRED'),
    confirmPassword: z.string().min(1, 'validation:required'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation:passwordsMismatch',
  });

export function CitizenProfilePage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((s) => s.clearSession);

  const [docType, setDocType] = useState('national_id_copy');
  const [contactSaved, setContactSaved] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['me', 'profile'],
    queryFn: () => apiRequest(API_ENDPOINTS.ME_PROFILE),
  });

  const profile = profileQuery.data?.data;

  const contactForm = useForm({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      phone: '',
      email: '',
      address: { governorateCode: '01', city: '', line: '' },
      nameEnFirst: '',
      nameEnSecond: '',
      nameEnThird: '',
      nameEnLast: '',
    },
  });

  useEffect(() => {
    if (profile) {
      contactForm.reset({
        phone: profile.phone || '',
        email: profile.email || '',
        address: profile.address || { governorateCode: '01', city: '', line: '' },
        nameEnFirst: profile.nameEn?.first || '',
        nameEnSecond: profile.nameEn?.second || '',
        nameEnThird: profile.nameEn?.third || '',
        nameEnLast: profile.nameEn?.last || '',
      });
    }
  }, [profile, contactForm]);

  const updateContactMutation = useMutation({
    mutationFn: (values) => {
      const normalized = normalizeEgyptianMobile(values.phone);
      const body = {
        phone: normalized.e164 || values.phone,
        email: values.email,
        address: values.address,
      };
      if (
        values.nameEnFirst &&
        values.nameEnSecond &&
        values.nameEnThird &&
        values.nameEnLast
      ) {
        body.nameEn = {
          first: values.nameEnFirst,
          second: values.nameEnSecond,
          third: values.nameEnThird,
          last: values.nameEnLast,
        };
      }
      return apiRequest(API_ENDPOINTS.ME_PROFILE, { method: 'PATCH', body });
    },
    onSuccess: () => {
      setContactSaved(true);
      queryClient.invalidateQueries({ queryKey: ['me', 'profile'] });
    },
  });

  const photoMutation = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiRequest(API_ENDPOINTS.ME_PROFILE_PHOTO, { method: 'PUT', body: fd });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me', 'profile'] }),
  });

  const uploadDocMutation = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', docType);
      return apiRequest(API_ENDPOINTS.ME_DOCUMENTS, { method: 'POST', body: fd });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me', 'profile'] }),
  });

  const deleteDocMutation = useMutation({
    mutationFn: (id) => apiRequest(API_ENDPOINTS.ME_DOCUMENT_BY_ID(id), { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me', 'profile'] }),
  });

  const pwForm = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const pwMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }) =>
      apiRequest(API_ENDPOINTS.AUTH_PASSWORD_CHANGE, {
        method: 'POST',
        body: { currentPassword, newPassword },
      }),
    onSuccess: () => {
      clearSession();
      navigate('/login', { replace: true });
    },
  });

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (profileQuery.isError) {
    return <ErrorState error={profileQuery.error} onRetry={profileQuery.refetch} />;
  }

  const verificationStatus =
    profile?.accounts?.citizen?.identityVerification?.status || 'unverified';

  return (
    <div className="space-y-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.profile')}
        EyebrowIcon={User}
        title={t('portal:profile.title')}
        subtitle={t('portal:profile.subtitle')}
        breadcrumbs={[
          { label: t('nav.portal'), to: '/portal' },
          { label: t('nav.profile') },
        ]}
        image="/images/hero-boulevard.jpg"
      />

      {/* Civil Identity + Photo */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t('portal:profile.civilCardTitle')}
            action={
              <StatusBadge
                status={verificationStatus}
                label={t(`status.${verificationStatus}`)}
              />
            }
          />
          <CardBody>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.fullName')}</dt>
                <dd className="mt-1 text-sm font-semibold">{profile.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:nationalId')}</dt>
                <dd dir="ltr" className="mt-1 text-sm font-semibold text-start font-mono-code">
                  {profile.nationalId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.dateOfBirth')}</dt>
                <dd dir="ltr" className="mt-1 text-sm font-semibold text-start font-mono-code">
                  {profile.dateOfBirth}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.gender')}</dt>
                <dd className="mt-1 text-sm font-semibold">{t(`gender.${profile.gender}`)}</dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:profile.nationality')}</dt>
                <dd className="mt-1 text-sm font-semibold">
                  {pickLocalized(profile.nationality?.name, language)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-muted">{t('portal:personNumber')}</dt>
                <dd dir="ltr" className="mt-1 text-sm font-semibold text-start font-mono-code">
                  #{profile.personNumber}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('portal:profile.photoTitle')} />
          <CardBody className="flex flex-col items-center gap-4">
            <ProtectedImage
              fileId={profile.photoFileId}
              alt={profile.fullName}
              className="h-32 w-32 rounded-xl border border-border-subtle"
            />
            {photoMutation.isError ? (
              <Alert tone="danger" className="w-full">
                {t(`errors:${photoMutation.error.code}`)}
              </Alert>
            ) : null}
            <div className="w-full">
              <FileDropzone
                accept="image/jpeg,image/png,image/webp"
                hint={t('documents.photoHint')}
                disabled={photoMutation.isPending}
                onFileSelected={(file) => photoMutation.mutate(file)}
              />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Contact Info & Latin Name */}
      <Card>
        <CardHeader title={t('portal:profile.contactTitle')} />
        <CardBody>
          {contactSaved ? (
            <Alert tone="success" className="mb-4">
              {t('portal:profile.saveSuccess')}
            </Alert>
          ) : null}
          {updateContactMutation.isError ? (
            <Alert tone="danger" className="mb-4">
              {t(`errors:${updateContactMutation.error.code}`)}
            </Alert>
          ) : null}

          <form
            onSubmit={contactForm.handleSubmit((vals) => {
              setContactSaved(false);
              updateContactMutation.mutate(vals);
            })}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="prof-phone"
                label={t('portal:phone')}
                error={contactForm.formState.errors.phone?.message}
                required
              >
                <Controller
                  name="phone"
                  control={contactForm.control}
                  render={({ field }) => <EgyptianPhoneInput id="prof-phone" {...field} />}
                />
              </FormField>

              <FormField
                id="prof-email"
                label={t('portal:email')}
                error={contactForm.formState.errors.email?.message}
                required
              >
                <Input
                  id="prof-email"
                  type="email"
                  dir="ltr"
                  className="text-start"
                  {...contactForm.register('email')}
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="prof-gov"
                label={t('auth:citizenRegister.governorate')}
                error={contactForm.formState.errors.address?.governorateCode?.message}
              >
                <Select id="prof-gov" {...contactForm.register('address.governorateCode')}>
                  {Object.entries(EGYPTIAN_GOVERNORATES).map(([code, lbl]) => (
                    <option key={code} value={code}>
                      {lbl[language]}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField
                id="prof-city"
                label={t('auth:citizenRegister.city')}
                error={contactForm.formState.errors.address?.city?.message}
              >
                <Input id="prof-city" {...contactForm.register('address.city')} />
              </FormField>

              <FormField
                id="prof-line"
                label={t('auth:citizenRegister.addressLine')}
                error={contactForm.formState.errors.address?.line?.message}
              >
                <Input id="prof-line" {...contactForm.register('address.line')} />
              </FormField>
            </div>

            <div className="border-t border-border-subtle pt-4">
              <p className="mb-2 text-xs font-semibold text-fg-secondary">
                {t('portal:profile.nameEnTitle')}
              </p>
              <div className="grid gap-3 sm:grid-cols-4">
                <Input
                  dir="ltr"
                  placeholder={t('auth:citizenRegister.firstName')}
                  {...contactForm.register('nameEnFirst')}
                />
                <Input
                  dir="ltr"
                  placeholder={t('auth:citizenRegister.secondName')}
                  {...contactForm.register('nameEnSecond')}
                />
                <Input
                  dir="ltr"
                  placeholder={t('auth:citizenRegister.thirdName')}
                  {...contactForm.register('nameEnThird')}
                />
                <Input
                  dir="ltr"
                  placeholder={t('auth:citizenRegister.lastName')}
                  {...contactForm.register('nameEnLast')}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={updateContactMutation.isPending}>
                {t('actions.save')}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Documents Wallet */}
      <Card>
        <CardHeader title={t('portal:profile.documentsTitle')} />
        <CardBody className="space-y-5">
          {uploadDocMutation.isError ? (
            <Alert tone="danger">{t(`errors:${uploadDocMutation.error.code}`)}</Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-fg-secondary">
                {t('portal:profile.docType')}
              </label>
              <Select value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="national_id_copy">{t('documents.types.national_id_copy')}</option>
                <option value="training_certificate">
                  {t('documents.types.training_certificate')}
                </option>
                <option value="medical_report">{t('documents.types.medical_report')}</option>
                <option value="police_report">{t('documents.types.police_report')}</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <FileDropzone
                hint={t('documents.uploadHint')}
                disabled={uploadDocMutation.isPending}
                onFileSelected={(file) => uploadDocMutation.mutate(file)}
              />
            </div>
          </div>

          <div className="divide-y divide-border-subtle">
            {(profile.documents || []).map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-brand" />
                  <div>
                    <p className="text-sm font-medium text-fg">
                      {t(`documents.types.${doc.type}`)}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {doc.file?.originalName} · {formatCairoDateTime(doc.createdAt, language)}
                    </p>
                    {doc.rejectionReason ? (
                      <p className="mt-0.5 text-xs text-status-danger-fg">{doc.rejectionReason}</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={doc.status} label={t(`status.${doc.status}`)} />
                  <DocumentActions file={doc.file} title={t(`documents.types.${doc.type}`)} />
                  {doc.status === 'pending_review' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteDocMutation.mutate(doc.id)}
                    >
                      <Trash2 className="h-4 w-4 text-status-danger-fg" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader title={t('portal:profile.passwordTitle')} />
        <CardBody>
          {pwMutation.isError ? (
            <Alert tone="danger" className="mb-4">
              {t(`errors:${pwMutation.error.code}`)}
            </Alert>
          ) : null}
          <form
            onSubmit={pwForm.handleSubmit((vals) => pwMutation.mutate(vals))}
            className="grid gap-4 sm:grid-cols-3"
            noValidate
          >
            <FormField
              id="cp-cur"
              label={t('auth:staffLogin.currentPassword')}
              error={pwForm.formState.errors.currentPassword?.message}
            >
              <Input id="cp-cur" type="password" {...pwForm.register('currentPassword')} />
            </FormField>
            <FormField
              id="cp-new"
              label={t('auth:resetPassword.newPasswordLabel')}
              error={pwForm.formState.errors.newPassword?.message}
            >
              <Input id="cp-new" type="password" {...pwForm.register('newPassword')} />
            </FormField>
            <FormField
              id="cp-confirm"
              label={t('auth:resetPassword.confirmPasswordLabel')}
              error={pwForm.formState.errors.confirmPassword?.message}
            >
              <Input id="cp-confirm" type="password" {...pwForm.register('confirmPassword')} />
            </FormField>
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" loading={pwMutation.isPending}>
                {t('auth:resetPassword.submit')}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
