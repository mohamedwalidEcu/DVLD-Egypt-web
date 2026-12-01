import { useTranslation } from 'react-i18next';
import { useLocale } from '../../app/providers/LocaleProvider.jsx';
import { formatEGP } from '../../lib/formatters/currency.js';

export function MoneyDisplay({ piasters, className = '' }) {
  const { language } = useLocale();
  useTranslation();

  return (
    <span dir="ltr" className={`inline-block font-semibold tabular-nums ${className}`}>
      {formatEGP(piasters, language)}
    </span>
  );
}
