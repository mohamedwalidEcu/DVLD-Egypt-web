import crypto from 'node:crypto';
import { PAYMENT_PROVIDERS } from '../../../config/constants.js';

export const counterCashProvider = {
  code: PAYMENT_PROVIDERS.COUNTER,

  createCashReference(paymentNumber) {
    return `CASH-${paymentNumber}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  },
};
