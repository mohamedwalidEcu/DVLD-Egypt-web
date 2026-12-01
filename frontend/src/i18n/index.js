import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import arAdmin from './locales/ar/admin.json';
import arAuth from './locales/ar/auth.json';
import arCommon from './locales/ar/common.json';
import arErrors from './locales/ar/errors.json';
import arPortal from './locales/ar/portal.json';
import arPublic from './locales/ar/public.json';
import arServices from './locales/ar/services.json';
import arValidation from './locales/ar/validation.json';

import enAdmin from './locales/en/admin.json';
import enAuth from './locales/en/auth.json';
import enCommon from './locales/en/common.json';
import enErrors from './locales/en/errors.json';
import enPortal from './locales/en/portal.json';
import enPublic from './locales/en/public.json';
import enServices from './locales/en/services.json';
import enValidation from './locales/en/validation.json';

const savedLang = typeof window !== 'undefined' ? localStorage.getItem('dvld_lang') : null;
const initialLanguage = savedLang === 'en' ? 'en' : 'ar';

i18n.use(initReactI18next).init({
  lng: initialLanguage,
  fallbackLng: 'ar',
  defaultNS: 'common',
  ns: ['common', 'public', 'auth', 'portal', 'services', 'admin', 'validation', 'errors'],
  resources: {
    ar: {
      common: arCommon,
      public: arPublic,
      auth: arAuth,
      portal: arPortal,
      services: arServices,
      admin: arAdmin,
      validation: arValidation,
      errors: arErrors,
    },
    en: {
      common: enCommon,
      public: enPublic,
      auth: enAuth,
      portal: enPortal,
      services: enServices,
      admin: enAdmin,
      validation: enValidation,
      errors: enErrors,
    },
  },
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
