import { PAYMENT_PROVIDERS } from '../../../config/constants.js';
import { paymobProvider } from './paymob.provider.js';
import { simulatedOnlineProvider } from './simulatedOnline.provider.js';

export function getOnlinePaymentProvider(providerCode = PAYMENT_PROVIDERS.SIMULATED) {
  if (providerCode === PAYMENT_PROVIDERS.PAYMOB) {
    return paymobProvider;
  }
  return simulatedOnlineProvider;
}
