import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { FormField } from '../../components/forms/FormField.jsx';
import { NationalIdInput } from '../../components/forms/NationalIdInput.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { egyptianNationalIdSchema } from '../../lib/validators/commonSchemas.js';
import { useAuthStore } from '../../stores/auth.store.js';

const schema = z.object({
  nationalId: egyptianNationalIdSchema,
  password: z.string().min(1, 'validation:required'),
});

export function CitizenLoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setSession = useAuthStore((s) => s.setSession);

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { nationalId: '', password: '' },
  });

  const loginMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest(API_ENDPOINTS.AUTH_CITIZEN_LOGIN, { method: 'POST', body: payload }),
    onSuccess: (res) => {
      setSession({ accessToken: res.data.accessToken, user: res.data.user });
      const redirect = searchParams.get('redirect');
      navigate(redirect && redirect.startsWith('/portal') ? redirect : '/portal', {
        replace: true,
      });
    },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="grid overflow-hidden rounded-3xl border border-border-subtle bg-surface shadow-xl lg:grid-cols-12">
        {/* Left/Start Showcase Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden border-b border-border-subtle bg-surface-subtle p-7 text-fg dark:border-b-0 dark:border-white/10 dark:bg-[#081529] dark:text-white sm:p-10 lg:col-span-5 lg:border-b-0 lg:border-e">
          <img
            src="/images/civic-center.jpg"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-8 mix-blend-luminosity dark:opacity-22"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/90 via-slate-50/88 to-rose-50/75 dark:from-[#071326]/90 dark:via-[#081529]/90 dark:to-[#050e1d]/96"
          />

          <div className="relative z-10 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1 text-xs font-semibold text-brand dark:border-white/15 dark:bg-white/10 dark:text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5 text-status-success-fg dark:text-emerald-400" />
              {t('brand.shortTitle')}
            </span>
            <h1 className="text-2xl font-extrabold leading-snug text-fg dark:text-white sm:text-3xl">
              {t('auth:citizenLogin.title')}
            </h1>
            <p className="text-sm leading-relaxed text-fg-secondary dark:text-slate-300">
              {t('auth:citizenLogin.subtitle')}
            </p>
          </div>

          <div className="relative z-10 mt-8 space-y-2.5 border-t border-border-subtle pt-6 dark:border-white/10">
            {[
              t('public:hero.stats.services'),
              t('public:hero.stats.currency'),
              t('public:hero.stats.availability'),
            ].map((feature) => (
              <div
                key={feature}
                className="flex items-center gap-2.5 text-xs font-medium text-fg-secondary dark:text-slate-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success-fg dark:text-emerald-400" />
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right/End Form Panel */}
        <div className="p-6 sm:p-10 lg:col-span-7">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/12 text-brand">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-fg">{t('nav.login')}</h2>
              <p className="text-xs text-fg-muted">{t('brand.subtitle')}</p>
            </div>
          </div>

          {loginMutation.isError ? (
            <Alert tone="danger" className="mb-5">
              {t(`errors:${loginMutation.error.code}`)}
            </Alert>
          ) : null}

          <form
            onSubmit={handleSubmit((values) => loginMutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <FormField
              id="nationalId"
              label={t('auth:citizenLogin.nationalIdLabel')}
              error={errors.nationalId?.message}
              required
            >
              <Controller
                name="nationalId"
                control={control}
                render={({ field }) => (
                  <NationalIdInput
                    id="nationalId"
                    placeholder={t('auth:citizenLogin.nationalIdPlaceholder')}
                    error={Boolean(errors.nationalId)}
                    {...field}
                  />
                )}
              />
            </FormField>

            <FormField
              id="password"
              label={t('auth:citizenLogin.passwordLabel')}
              error={errors.password?.message}
              required
            >
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder={t('auth:citizenLogin.passwordPlaceholder')}
                error={Boolean(errors.password)}
                {...register('password')}
              />
            </FormField>

            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-brand hover:underline"
              >
                {t('auth:citizenLogin.forgotLink')}
              </Link>
            </div>

            <Button type="submit" size="lg" className="w-full" loading={loginMutation.isPending}>
              {t('auth:citizenLogin.submit')}
            </Button>
          </form>

          <p className="mt-6 border-t border-border-subtle pt-5 text-center text-sm text-fg-muted">
            {t('auth:citizenLogin.noAccount')}{' '}
            <Link to="/register" className="font-bold text-brand hover:underline">
              {t('auth:citizenLogin.registerLink')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
