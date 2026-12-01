import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { FormField } from '../../components/forms/FormField.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';

const schema = z
  .object({
    token: z.string().trim().min(10, 'validation:required'),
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

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      token: searchParams.get('token') || '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const mutation = useMutation({
    mutationFn: ({ token, newPassword }) =>
      apiRequest(API_ENDPOINTS.AUTH_PASSWORD_RESET, {
        method: 'POST',
        body: { token, newPassword },
      }),
  });

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader title={t('auth:resetPassword.title')} />
        <CardBody>
          {mutation.isError ? (
            <Alert tone="danger" className="mb-4">
              {t(`errors:${mutation.error.code}`)}
            </Alert>
          ) : null}

          {mutation.isSuccess ? (
            <Alert tone="success" className="mb-4">
              <p>{t('auth:resetPassword.success')}</p>
              <Link to="/login" className="mt-2 inline-block font-semibold underline">
                {t('auth:citizenRegister.loginLink')}
              </Link>
            </Alert>
          ) : null}

          <form
            onSubmit={handleSubmit((values) => mutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <FormField
              id="reset-token"
              label={t('auth:resetPassword.tokenLabel')}
              error={errors.token?.message}
              required
            >
              <Input id="reset-token" dir="ltr" {...register('token')} />
            </FormField>

            <FormField
              id="reset-pw"
              label={t('auth:resetPassword.newPasswordLabel')}
              error={errors.newPassword?.message}
              required
            >
              <Input id="reset-pw" type="password" {...register('newPassword')} />
            </FormField>

            <FormField
              id="reset-confirm"
              label={t('auth:resetPassword.confirmPasswordLabel')}
              error={errors.confirmPassword?.message}
              required
            >
              <Input id="reset-confirm" type="password" {...register('confirmPassword')} />
            </FormField>

            <Button type="submit" className="w-full" loading={mutation.isPending}>
              {t('auth:resetPassword.submit')}
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
