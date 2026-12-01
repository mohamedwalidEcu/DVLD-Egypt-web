import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { LockKeyhole, Shield } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { FormField } from '../../components/forms/FormField.jsx';
import { BrandEmblem } from '../../components/navigation/BrandEmblem.jsx';
import { LanguageSwitcher } from '../../components/navigation/LanguageSwitcher.jsx';
import { ThemeToggle } from '../../components/navigation/ThemeToggle.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { ACCOUNT_TYPES } from '../../constants/permissions.js';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { useAuthStore } from '../../stores/auth.store.js';

const loginSchema = z.object({
  username: z.string().trim().min(1, 'validation:required'),
  password: z.string().min(1, 'validation:required'),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'validation:required'),
    newPassword: z
      .string()
      .min(12, 'validation:PASSWORD_STAFF_MIN_12')
      .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), 'validation:PASSWORD_LETTER_DIGIT_REQUIRED'),
    confirmPassword: z.string().min(1, 'validation:required'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation:passwordsMismatch',
  });

export function StaffLoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const clearSession = useAuthStore((s) => s.clearSession);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  });

  const changeForm = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const loginMutation = useMutation({
    mutationFn: (payload) =>
      apiRequest(API_ENDPOINTS.AUTH_STAFF_LOGIN, { method: 'POST', body: payload }),
    onSuccess: (res) => {
      setSession({ accessToken: res.data.accessToken, user: res.data.user });
      if (!res.data.user.mustChangePassword) {
        const redirect = searchParams.get('redirect');
        navigate(redirect && redirect.startsWith('/admin') ? redirect : '/admin', {
          replace: true,
        });
      }
    },
  });

  const changeMutation = useMutation({
    mutationFn: ({ currentPassword, newPassword }) =>
      apiRequest(API_ENDPOINTS.AUTH_PASSWORD_CHANGE, {
        method: 'POST',
        body: { currentPassword, newPassword },
      }),
    onSuccess: () => {
      clearSession();
      loginForm.reset({ username: user?.username || '', password: '' });
      changeForm.reset();
    },
  });

  const needsPasswordChange =
    user?.accountType === ACCOUNT_TYPES.STAFF && user?.mustChangePassword;

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-canvas px-4 py-8 dark:bg-[#071224]">
      <img
        src="/images/hero-boulevard.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-6 mix-blend-luminosity dark:opacity-15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/95 via-slate-50/90 to-rose-50/60 dark:from-[#061021]/95 dark:via-[#091931]/92 dark:to-[#0b1f3b]/90"
      />

      {/* Top Bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <BrandEmblem to="/" />
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </div>

      {/* Main Centered Card */}
      <div className="relative z-10 mx-auto my-8 w-full max-w-md">
        <Card className="border-white/15 shadow-2xl">
          <CardHeader
            title={
              needsPasswordChange
                ? t('auth:staffLogin.forceChangeTitle')
                : t('auth:staffLogin.title')
            }
            subtitle={
              needsPasswordChange
                ? t('auth:staffLogin.forceChangeSubtitle')
                : t('auth:staffLogin.subtitle')
            }
            action={
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-500/12 text-brand">
                {needsPasswordChange ? (
                  <LockKeyhole className="h-5 w-5" />
                ) : (
                  <Shield className="h-5 w-5" />
                )}
              </span>
            }
          />
          <CardBody>
            {needsPasswordChange ? (
              <>
                {changeMutation.isError ? (
                  <Alert tone="danger" className="mb-4">
                    <p>{t(`errors:${changeMutation.error.code}`)}</p>
                    {Array.isArray(changeMutation.error.details) &&
                    changeMutation.error.details.length > 0 ? (
                      <ul className="mt-1.5 list-disc ps-4 text-xs">
                        {changeMutation.error.details.map((d, idx) => (
                          <li key={idx}>{t(`validation:${d.code}`, { defaultValue: d.code })}</li>
                        ))}
                      </ul>
                    ) : null}
                  </Alert>
                ) : null}

                <form
                  onSubmit={changeForm.handleSubmit((vals) => changeMutation.mutate(vals))}
                  className="space-y-4"
                  noValidate
                >
                  <FormField
                    id="force-cur"
                    label={t('auth:staffLogin.currentPassword')}
                    error={changeForm.formState.errors.currentPassword?.message}
                    required
                  >
                    <Input
                      id="force-cur"
                      type="password"
                      {...changeForm.register('currentPassword')}
                    />
                  </FormField>
                  <FormField
                    id="force-new"
                    label={t('auth:staffLogin.newPassword')}
                    error={changeForm.formState.errors.newPassword?.message}
                    required
                  >
                    <Input
                      id="force-new"
                      type="password"
                      {...changeForm.register('newPassword')}
                    />
                  </FormField>
                  <FormField
                    id="force-confirm"
                    label={t('auth:staffLogin.confirmNewPassword')}
                    error={changeForm.formState.errors.confirmPassword?.message}
                    required
                  >
                    <Input
                      id="force-confirm"
                      type="password"
                      {...changeForm.register('confirmPassword')}
                    />
                  </FormField>

                  <Button type="submit" size="lg" className="w-full" loading={changeMutation.isPending}>
                    {t('auth:staffLogin.savePassword')}
                  </Button>
                </form>
              </>
            ) : (
              <>
                {loginMutation.isError ? (
                  <Alert tone="danger" className="mb-4">
                    {t(`errors:${loginMutation.error.code}`)}
                  </Alert>
                ) : null}

                <form
                  onSubmit={loginForm.handleSubmit((vals) => loginMutation.mutate(vals))}
                  className="space-y-4"
                  noValidate
                >
                  <FormField
                    id="staff-username"
                    label={t('auth:staffLogin.usernameLabel')}
                    error={loginForm.formState.errors.username?.message}
                    required
                  >
                    <Input
                      id="staff-username"
                      dir="ltr"
                      className="text-start"
                      placeholder={t('auth:staffLogin.usernamePlaceholder')}
                      {...loginForm.register('username')}
                    />
                  </FormField>

                  <FormField
                    id="staff-password"
                    label={t('auth:staffLogin.passwordLabel')}
                    error={loginForm.formState.errors.password?.message}
                    required
                  >
                    <Input
                      id="staff-password"
                      type="password"
                      autoComplete="current-password"
                      {...loginForm.register('password')}
                    />
                  </FormField>

                  <Button type="submit" size="lg" className="w-full" loading={loginMutation.isPending}>
                    {t('auth:staffLogin.submit')}
                  </Button>
                </form>

                <p className="mt-6 border-t border-border-subtle pt-4 text-center text-sm text-fg-muted">
                  <Link to="/login" className="font-bold text-brand hover:underline">
                    {t('auth:staffLogin.citizenPortalLink')}
                  </Link>
                </p>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Bottom Legal Note */}
      <p className="relative z-10 text-center text-xs text-slate-400">{t('footer.rights')}</p>
    </div>
  );
}
