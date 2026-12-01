import { formatEGP } from '../../lib/formatters/currency.js';
import { formatCairoDate, formatCairoDateTime } from '../../lib/formatters/dates.js';

/**
 * Interpolates a template-based backend notification dynamically in the active UI language.
 */
export function formatNotificationContent(notification, t, language) {
  const params = notification?.params || {};
  const key = notification?.templateKey || 'generic';

  const safeStatusLabel = params.status
    ? t(`services:statuses.${params.status}`, {
        defaultValue: t(`status.${params.status}`, { defaultValue: params.status }),
      })
    : '';
  const serviceLabel = params.serviceCode
    ? t(`services:serviceNames.${params.serviceCode}`, { defaultValue: params.serviceCode })
    : '';
  const testLabel = params.testTypeCode
    ? t(`services:testNames.${params.testTypeCode}`, { defaultValue: params.testTypeCode })
    : '';
  const docLabel = params.documentType
    ? t(`documents.types.${params.documentType}`, { defaultValue: params.documentType })
    : '';

  const amountFormatted =
    params.amountPiasters != null ? formatEGP(params.amountPiasters, language) : '';
  const fineFormatted =
    params.fineFeesPiasters != null ? formatEGP(params.fineFeesPiasters, language) : '';
  const appointmentDateFormatted = params.appointmentDate
    ? formatCairoDateTime(params.appointmentDate, language)
    : '';
  const expirationDateFormatted = params.expirationDate
    ? formatCairoDate(params.expirationDate, language)
    : '';

  const i18nKeyMap = {
    'application.status_changed': 'portal:notifications.templates.applicationStatusChanged',
    'payment.paid': 'portal:notifications.templates.paymentPaid',
    'payment.failed': 'portal:notifications.templates.paymentFailed',
    'payment.expired': 'portal:notifications.templates.paymentExpired',
    'appointment.booked': 'portal:notifications.templates.appointmentBooked',
    'appointment.rescheduled': 'portal:notifications.templates.appointmentRescheduled',
    'appointment.cancelled': 'portal:notifications.templates.appointmentCancelled',
    'appointment.reminder': 'portal:notifications.templates.appointmentReminder',
    'appointment.no_show_first': 'portal:notifications.templates.appointmentNoShowFirst',
    'appointment.no_show_second': 'portal:notifications.templates.appointmentNoShowSecond',
    'appointment.no_show_cancelled': 'portal:notifications.templates.appointmentNoShowCancelled',
    'test.result_recorded': 'portal:notifications.templates.testResultRecorded',
    'license.issued': 'portal:notifications.templates.licenseIssued',
    'license.detained': 'portal:notifications.templates.licenseDetained',
    'license.released': 'portal:notifications.templates.licenseReleased',
    'license.expiring_soon': 'portal:notifications.templates.licenseExpiringSoon',
    'document.rejected': 'portal:notifications.templates.documentRejected',
    'security.token_reuse': 'portal:notifications.templates.securityTokenReuse',
    'security.password_changed': 'portal:notifications.templates.securityPasswordChanged',
  };

  const baseKey = i18nKeyMap[key];
  const interpolationValues = {
    ...params,
    status: safeStatusLabel,
    serviceName: serviceLabel,
    testType: testLabel,
    documentType: docLabel,
    amount: amountFormatted,
    fineAmount: fineFormatted,
    appointmentDate: appointmentDateFormatted,
    expirationDate: expirationDateFormatted,
    resultLabel:
      params.result === 'pass'
        ? t('portal:notifications.passLabel')
        : params.result === 'fail'
          ? t('portal:notifications.failLabel')
          : params.result || '',
  };

  if (!baseKey) {
    return {
      title: key,
      body: '',
    };
  }

  return {
    title: t(`${baseKey}.title`, interpolationValues),
    body: t(`${baseKey}.body`, interpolationValues),
  };
}
