import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { PageHeroBanner } from '../../components/data-display/PageHeroBanner.jsx';
import { EgyptianPhoneInput } from '../../components/forms/EgyptianPhoneInput.jsx';
import { FormField } from '../../components/forms/FormField.jsx';
import { NationalIdInput } from '../../components/forms/NationalIdInput.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { EGYPTIAN_GOVERNORATES } from '../../constants/governorates.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import {
  egyptianNationalIdSchema,
  egyptianPhoneSchema,
  namePartSchema,
} from '../../lib/validators/commonSchemas.js';
import { parseEgyptianNationalId } from '../../lib/validators/egyptianNationalId.js';
import { normalizeEgyptianMobile } from '../../lib/validators/egyptianPhone.js';
import { useAuthStore } from '../../stores/auth.store.js';

const registerSchema = z
  .object({
    nationalId: egyptianNationalIdSchema,
    name: z.object({
      first: namePartSchema,
      second: namePartSchema,
      third: namePartSchema,
      last: namePartSchema,
    }),
    dateOfBirth: z.string().min(1, 'validation:required'),
    gender: z.enum(['male', 'female']),
    address: z.object({
      governorateCode: z.string().min(2, 'validation:required'),
      city: z.string().trim().min(2, 'validation:required'),
      line: z.string().trim().min(3, 'validation:required'),
    }),
    phone: egyptianPhoneSchema,
    email: z.string().trim().email('validation:email'),
    password: z
      .string()
      .min(8, 'validation:PASSWORD_MIN_8')
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), 'validation:PASSWORD_LETTER_DIGIT_REQUIRED'),
    confirmPassword: z.string().min(1, 'validation:required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation:passwordsMismatch',
  });

export function CitizenRegisterPage() {
  const { t } = useTranslation();
  const { language } = useLocale();
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  const {
    control,
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      nationalId: '',
      name: { first: '', second: '', third: '', last: '' },
      dateOfBirth: '',
      gender: 'male',
      address: { governorateCode: '01', city: '', line: '' },
      phone: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const watchedNid = watch('nationalId');
  const parsedNid = parseEgyptianNationalId(watchedNid);

  // Auto-populate DOB, gender, and governorate when a valid 14-digit NID is typed
  useEffect(() => {
    if (parsedNid.valid) {
      setValue('dateOfBirth', parsedNid.dateOfBirth, { shouldValidate: true });
      setValue('gender', parsedNid.gender, { shouldValidate: true });
      setValue('address.governorateCode', parsedNid.governorateCode, { shouldValidate: true });
    }
  }, [
    parsedNid.valid,
    parsedNid.dateOfBirth,
    parsedNid.gender,
    parsedNid.governorateCode,
    setValue,
  ]);

  const registerMutation = useMutation({
    mutationFn: ({ confirmPassword: _unused, ...values }) => {
      const normalizedPhone = normalizeEgyptianMobile(values.phone);
      return apiRequest(API_ENDPOINTS.AUTH_CITIZEN_REGISTER, {
        method: 'POST',
        body: {
          ...values,
          phone: normalizedPhone.e164 || values.phone,
        },
      });
    },
    onSuccess: (res) => {
      setSession({ accessToken: res.data.accessToken, user: res.data.user });
      navigate('/portal', { replace: true });
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeroBanner
        compact
        eyebrow={t('nav.register')}
        EyebrowIcon={UserPlus}
        title={t('auth:citizenRegister.title')}
        subtitle={t('auth:citizenRegister.subtitle')}
        breadcrumbs={[
          { label: t('nav.home'), to: '/' },
          { label: t('nav.register') },
        ]}
        image="/images/hero-boulevard.jpg"
      />

      <Card className="shadow-md">
        <CardBody>
          {registerMutation.isError ? (
            <Alert tone="danger" className="mb-6">
              {t(`errors:${registerMutation.error.code}`)}
            </Alert>
          ) : null}

          <form
            onSubmit={handleSubmit((values) => registerMutation.mutate(values))}
            className="space-y-8"
            noValidate
          >
            {/* Section 1: Identity & 4-Part Name */}
            <section className="space-y-4">
              <div className="flex items-center gap-3 border-b border-border-subtle pb-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand font-mono-code text-xs font-extrabold text-white">
                  01
                </span>
                <h3 className="text-base font-bold text-fg">
                  {t('auth:citizenRegister.step1Title')}
                </h3>
              </div>

              <FormField
                id="reg-nid"
                label={t('auth:citizenRegister.nationalIdLabel')}
                error={errors.nationalId?.message}
                required
              >
                <Controller
                  name="nationalId"
                  control={control}
                  render={({ field }) => (
                    <NationalIdInput
                      id="reg-nid"
                      placeholder="29805140101234"
                      error={Boolean(errors.nationalId)}
                      {...field}
                    />
                  )}
                />
              </FormField>

              {parsedNid.valid ? (
                <Alert tone="info" title={t('auth:citizenRegister.nidPreviewTitle')}>
                  <div className="mt-1 flex flex-wrap gap-4 text-xs font-medium">
                    <span>
                      {t('auth:citizenRegister.dateOfBirth')}:{' '}
                      <strong dir="ltr" className="font-mono-code">
                        {parsedNid.dateOfBirth}
                      </strong>
                    </span>
                    <span>
                      {t('auth:citizenRegister.gender')}:{' '}
                      <strong>{t(`gender.${parsedNid.gender}`)}</strong>
                    </span>
                    <span>
                      {t('auth:citizenRegister.governorate')}:{' '}
                      <strong>{parsedNid.governorate[language]}</strong>
                    </span>
                  </div>
                </Alert>
              ) : null}

              <div>
                <p className="mb-2 text-xs text-fg-muted">{t('auth:citizenRegister.nameHint')}</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FormField
                    id="name-first"
                    label={t('auth:citizenRegister.firstName')}
                    error={errors.name?.first?.message}
                    required
                  >
                    <Input
                      id="name-first"
                      error={Boolean(errors.name?.first)}
                      {...register('name.first')}
                    />
                  </FormField>
                  <FormField
                    id="name-second"
                    label={t('auth:citizenRegister.secondName')}
                    error={errors.name?.second?.message}
                    required
                  >
                    <Input
                      id="name-second"
                      error={Boolean(errors.name?.second)}
                      {...register('name.second')}
                    />
                  </FormField>
                  <FormField
                    id="name-third"
                    label={t('auth:citizenRegister.thirdName')}
                    error={errors.name?.third?.message}
                    required
                  >
                    <Input
                      id="name-third"
                      error={Boolean(errors.name?.third)}
                      {...register('name.third')}
                    />
                  </FormField>
                  <FormField
                    id="name-last"
                    label={t('auth:citizenRegister.lastName')}
                    error={errors.name?.last?.message}
                    required
                  >
                    <Input
                      id="name-last"
                      error={Boolean(errors.name?.last)}
                      {...register('name.last')}
                    />
                  </FormField>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="reg-dob"
                  label={t('auth:citizenRegister.dateOfBirth')}
                  error={errors.dateOfBirth?.message}
                  required
                >
                  <Input
                    id="reg-dob"
                    type="date"
                    dir="ltr"
                    error={Boolean(errors.dateOfBirth)}
                    {...register('dateOfBirth')}
                  />
                </FormField>

                <FormField
                  id="reg-gender"
                  label={t('auth:citizenRegister.gender')}
                  error={errors.gender?.message}
                  required
                >
                  <Select id="reg-gender" {...register('gender')}>
                    <option value="male">{t('gender.male')}</option>
                    <option value="female">{t('gender.female')}</option>
                  </Select>
                </FormField>
              </div>
            </section>

            {/* Section 2: Address, Contact & Password */}
            <section className="space-y-4">
              <div className="flex items-center gap-3 border-b border-border-subtle pb-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#081529] font-mono-code text-xs font-extrabold text-white">
                  02
                </span>
                <h3 className="text-base font-bold text-fg">
                  {t('auth:citizenRegister.step2Title')}
                </h3>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="reg-gov"
                  label={t('auth:citizenRegister.governorate')}
                  error={errors.address?.governorateCode?.message}
                  required
                >
                  <Select id="reg-gov" {...register('address.governorateCode')}>
                    {Object.entries(EGYPTIAN_GOVERNORATES).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label[language]}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField
                  id="reg-city"
                  label={t('auth:citizenRegister.city')}
                  error={errors.address?.city?.message}
                  required
                >
                  <Input
                    id="reg-city"
                    error={Boolean(errors.address?.city)}
                    {...register('address.city')}
                  />
                </FormField>
              </div>

              <FormField
                id="reg-line"
                label={t('auth:citizenRegister.addressLine')}
                error={errors.address?.line?.message}
                required
              >
                <Input
                  id="reg-line"
                  error={Boolean(errors.address?.line)}
                  {...register('address.line')}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="reg-phone"
                  label={t('auth:citizenRegister.phone')}
                  error={errors.phone?.message}
                  required
                >
                  <Controller
                    name="phone"
                    control={control}
                    render={({ field }) => (
                      <EgyptianPhoneInput
                        id="reg-phone"
                        placeholder={t('auth:citizenRegister.phonePlaceholder')}
                        error={Boolean(errors.phone)}
                        {...field}
                      />
                    )}
                  />
                </FormField>

                <FormField
                  id="reg-email"
                  label={t('auth:citizenRegister.email')}
                  error={errors.email?.message}
                  required
                >
                  <Input
                    id="reg-email"
                    type="email"
                    dir="ltr"
                    className="text-start"
                    error={Boolean(errors.email)}
                    {...register('email')}
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="reg-password"
                  label={t('auth:citizenRegister.password')}
                  hint={t('auth:citizenRegister.passwordHint')}
                  error={errors.password?.message}
                  required
                >
                  <Input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    error={Boolean(errors.password)}
                    {...register('password')}
                  />
                </FormField>

                <FormField
                  id="reg-confirm"
                  label={t('auth:citizenRegister.confirmPassword')}
                  error={errors.confirmPassword?.message}
                  required
                >
                  <Input
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    error={Boolean(errors.confirmPassword)}
                    {...register('confirmPassword')}
                  />
                </FormField>
              </div>
            </section>

            <Button type="submit" size="lg" className="w-full" loading={registerMutation.isPending}>
              {t('auth:citizenRegister.submit')}
            </Button>
          </form>

          <p className="mt-6 border-t border-border-subtle pt-4 text-center text-sm text-fg-muted">
            {t('auth:citizenRegister.hasAccount')}{' '}
            <Link to="/login" className="font-bold text-brand hover:underline">
              {t('auth:citizenRegister.loginLink')}
            </Link>
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
