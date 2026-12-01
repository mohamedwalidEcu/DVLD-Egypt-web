import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { Button } from '../ui/Button.jsx';

export function LanguageSwitcher({ className = '' }) {
  const { t } = useTranslation();
  const { language, toggleLanguage } = useLocale();

  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={toggleLanguage}
      aria-label={t('language.switchLabel')}
      className={`gap-1.5 ${className}`}
    >
      <Languages className="h-4 w-4 text-brand" />
      <span className="text-xs font-semibold">
        {language === 'ar' ? t('language.en') : t('language.ar')}
      </span>
    </Button>
  );
}
