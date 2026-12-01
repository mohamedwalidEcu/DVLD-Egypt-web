import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function BrandEmblem({ to = '/', compact = false, variant = 'default', className = '' }) {
  const { t } = useTranslation();
  const isDarkSurface = variant === 'dark';

  return (
    <Link to={to} className={`group inline-flex min-w-0 items-center gap-3 text-start ${className}`}>
      <img
        src="/logo.png"
        alt={t('brand.shortTitle')}
        className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-md shadow-brand/20 ring-1 ring-border-subtle transition-transform duration-200 group-hover:scale-105 dark:ring-white/20"
      />
      {!compact ? (
        <span className="min-w-0">
          <span
            className={`block truncate text-sm font-extrabold tracking-tight sm:text-base ${
              isDarkSurface ? 'text-white' : 'text-fg'
            }`}
          >
            {t('brand.shortTitle')}
          </span>
          <span
            className={`hidden truncate text-[11px] font-medium sm:block ${
              isDarkSurface ? 'text-slate-300/85' : 'text-fg-muted'
            }`}
          >
            {t('brand.title')}
          </span>
        </span>
      ) : null}
    </Link>
  );
}
