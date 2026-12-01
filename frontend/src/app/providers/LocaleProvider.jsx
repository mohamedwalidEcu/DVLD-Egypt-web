import { DirectionProvider } from '@radix-ui/react-direction';
import { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { API_ENDPOINTS } from '../../lib/api/endpoints.js';
import { apiRequest } from '../../lib/api/httpClient.js';
import { useAuthStore } from '../../stores/auth.store.js';

const LocaleContext = createContext(null);

export function LocaleProvider({ children }) {
  const { i18n } = useTranslation();
  const [language, setLanguageState] = useState(() => (i18n.language === 'en' ? 'en' : 'ar'));

  const dir = language === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language, dir]);

  const changeLanguage = async (nextLang) => {
    const normalized = nextLang === 'en' ? 'en' : 'ar';
    await i18n.changeLanguage(normalized);
    setLanguageState(normalized);
    localStorage.setItem('dvld_lang', normalized);

    if (useAuthStore.getState().accessToken) {
      apiRequest(API_ENDPOINTS.AUTH_ME_PREFERENCES, {
        method: 'PATCH',
        body: { language: normalized },
      }).catch(() => {});
    }
  };

  const toggleLanguage = () => {
    changeLanguage(language === 'ar' ? 'en' : 'ar');
  };

  return (
    <LocaleContext.Provider value={{ language, dir, changeLanguage, toggleLanguage }}>
      <DirectionProvider dir={dir}>{children}</DirectionProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider');
  return ctx;
}
