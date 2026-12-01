import { PAYMENT_PROVIDERS } from '../../../config/constants.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../../shared/errors/errorCodes.js';

/**
 * Plug-in adapter stub for future live Paymob / Fawry integration (Approved D-05).
 */
export const paymobProvider = {
  code: PAYMENT_PROVIDERS.PAYMOB,

  async createCheckoutSession() {
    throw new AppError(
      503,
      ERROR_CODES.PAYMENT_PROVIDER_UNAVAILABLE,
      'Live Paymob credentials are not configured in this environment'
    );
  },

  verifyWebhookSignature() {
    throw new AppError(
      503,
      ERROR_CODES.PAYMENT_PROVIDER_UNAVAILABLE,
      'Live Paymob webhook secret is not configured'
    );
  },
};
