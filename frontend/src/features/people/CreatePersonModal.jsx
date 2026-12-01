import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { EgyptianPhoneInput } from '../../components/forms/EgyptianPhoneInput.jsx';
import { FormField } from '../../components/forms/FormField.jsx';
import { NationalIdInput } from '../../components/forms/NationalIdInput.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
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

const createPersonSchema = z.object({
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
  email: z.string().trim().email('validation:email').or(z.literal('')).optional(),
});

export function CreatePersonModal({
  open,
  onClose,
  language,
  onCreated,
  initialNationalId = '',
}) {
  const { t } = useTranslation();
  const {
    control,
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createPersonSchema),
    defaultValues: {
      nationalId: initialNationalId,
      name: { first: '', second: '', third: '', last: '' },
      dateOfBirth: '',
      gender: 'male',
      address: { governorateCode: '01', city: '', line: '' },
      phone: '',
      email: '',
    },
  });

  const watchedNid = watch('nationalId');
  const parsedNid = parseEgyptianNationalId(watchedNid);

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

  const mutation = useMutation({
    mutationFn: (vals) => {
      const normalized = normalizeEgyptianMobile(vals.phone);
      const body = {
        ...vals,
        phone: normalized.e164 || vals.phone,
        email: vals.email || undefined,
      };
      return apiRequest(API_ENDPOINTS.PEOPLE, { method: 'POST', body });
    },
    onSuccess: (res) => onCreated?.(res),
  });

  return (
    <Modal open={open} onOpenChange={onClose} title={t('admin:people.createButton')} maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4" noValidate>
        {mutation.isError ? (
          <Alert tone="danger">{t(`errors:${mutation.error.code}`)}</Alert>
        ) : null}

        <FormField
          id="cp-nid"
          label={t('auth:citizenRegister.nationalIdLabel')}
          error={errors.nationalId?.message}
          required
        >
          <Controller
            name="nationalId"
            control={control}
            render={({ field }) => <NationalIdInput id="cp-nid" {...field} />}
          />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-4">
          <FormField id="cp-f" label={t('auth:citizenRegister.firstName')} error={errors.name?.first?.message} required>
            <Input id="cp-f" {...register('name.first')} />
          </FormField>
          <FormField id="cp-s" label={t('auth:citizenRegister.secondName')} error={errors.name?.second?.message} required>
            <Input id="cp-s" {...register('name.second')} />
          </FormField>
          <FormField id="cp-t" label={t('auth:citizenRegister.thirdName')} error={errors.name?.third?.message} required>
            <Input id="cp-t" {...register('name.third')} />
          </FormField>
          <FormField id="cp-l" label={t('auth:citizenRegister.lastName')} error={errors.name?.last?.message} required>
            <Input id="cp-l" {...register('name.last')} />
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="cp-dob" label={t('auth:citizenRegister.dateOfBirth')} error={errors.dateOfBirth?.message} required>
            <Input id="cp-dob" type="date" dir="ltr" {...register('dateOfBirth')} />
          </FormField>
          <FormField id="cp-gen" label={t('auth:citizenRegister.gender')} error={errors.gender?.message} required>
            <Select id="cp-gen" {...register('gender')}>
              <option value="male">{t('gender.male')}</option>
              <option value="female">{t('gender.female')}</option>
            </Select>
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormField id="cp-phone" label={t('auth:citizenRegister.phone')} error={errors.phone?.message} required>
            <Controller
              name="phone"
              control={control}
              render={({ field }) => <EgyptianPhoneInput id="cp-phone" {...field} />}
            />
          </FormField>
          <FormField id="cp-email" label={t('auth:citizenRegister.email')} error={errors.email?.message}>
            <Input id="cp-email" type="email" dir="ltr" className="text-start" {...register('email')} />
          </FormField>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <FormField id="cp-gov" label={t('auth:citizenRegister.governorate')} error={errors.address?.governorateCode?.message}>
            <Select id="cp-gov" {...register('address.governorateCode')}>
              {Object.entries(EGYPTIAN_GOVERNORATES).map(([code, lbl]) => (
                <option key={code} value={code}>
                  {lbl[language]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="cp-city" label={t('auth:citizenRegister.city')} error={errors.address?.city?.message} required>
            <Input id="cp-city" {...register('address.city')} />
          </FormField>
          <FormField id="cp-line" label={t('auth:citizenRegister.addressLine')} error={errors.address?.line?.message} required>
            <Input id="cp-line" {...register('address.line')} />
          </FormField>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            {t('actions.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
