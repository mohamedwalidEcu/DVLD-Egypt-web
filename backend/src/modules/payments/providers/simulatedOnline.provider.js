import crypto from 'node:crypto';
import { PAYMENT_PROVIDERS } from '../../../config/constants.js';
import { env } from '../../../config/env.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { ERROR_CODES } from '../../../shared/errors/errorCodes.js';

/**
 * Simulated online EGP checkout provider (Approved D-05 for development & demo).
 * Disabled automatically when NODE_ENV === 'production'.
 */
export const simulatedOnlineProvider = {
  code: PAYMENT_PROVIDERS.SIMULATED,

  assertAvailable() {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        503,
        ERROR_CODES.PAYMENT_PROVIDER_UNAVAILABLE,
        'Simulated payment provider is disabled in production'
      );
    }
  },

  async createCheckoutSession(payment) {
    this.assertAvailable();
    return {
      provider: this.code,
      checkoutUrl: `/portal/payments/${payment._id}/checkout`,
    };
  },

  async simulateConfirmation(payment) {
    this.assertAvailable();
    return {
      providerReference: `SIM-${payment.paymentNumber}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    };
  },

  verifyWebhookSignature() {
    this.assertAvailable();
    return true;
  },
};
