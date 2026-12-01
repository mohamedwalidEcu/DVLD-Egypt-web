import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { FormField } from '../../components/forms/FormField.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardBody, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';

const schema = z.object({
  email: z.string().trim().email('validation:email'),
});

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const mutation = useMutation({
    mutationFn: (body) =>
      apiRequest(API_ENDPOINTS.AUTH_PASSWORD_FORGOT, { method: 'POST', body }),
  });

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardHeader
          title={t('auth:forgotPassword.title')}
          subtitle={t('auth:forgotPassword.subtitle')}
        />
        <CardBody>
          {mutation.isSuccess ? (
            <Alert tone="success" className="mb-4">
              <p>{t('auth:forgotPassword.sentSuccess')}</p>
              {mutation.data?.data?.devResetToken ? (
                <div className="mt-2 space-y-2 text-xs">
                  <p className="font-semibold">{t('auth:forgotPassword.devTokenLabel')}</p>
                  <code className="block break-all rounded bg-surface p-2 font-mono-code">
                    {mutation.data.data.devResetToken}
                  </code>
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(
                      mutation.data.data.devResetToken
                    )}`}
                    className="inline-block font-semibold text-brand underline"
                  >
                    {t('auth:forgotPassword.goToReset')}
                  </Link>
                </div>
              ) : null}
            </Alert>
          ) : null}

          <form
            onSubmit={handleSubmit((values) => mutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <FormField
              id="forgot-email"
              label={t('auth:forgotPassword.emailLabel')}
              error={errors.email?.message}
              required
            >
              <Input
                id="forgot-email"
                type="email"
                dir="ltr"
                className="text-start"
                error={Boolean(errors.email)}
                {...register('email')}
              />
            </FormField>

            <Button type="submit" className="w-full" loading={mutation.isPending}>
              {t('auth:forgotPassword.submit')}
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
