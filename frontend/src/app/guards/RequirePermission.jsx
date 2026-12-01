import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth.store.js';

export function RequirePermission({ anyOf = [], children = null }) {
  const { t } = useTranslation();
  const hasAny = useAuthStore((s) => s.hasAnyPermission);

  if (anyOf.length > 0 && !hasAny(anyOf)) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-xl border border-border-subtle bg-surface p-8 text-center">
        <h2 className="text-lg font-semibold text-fg">{t('errors:FORBIDDEN')}</h2>
        <p className="mt-2 text-sm text-fg-muted">{t('states.emptyDescription')}</p>
      </div>
    );
  }

  return children || <Outlet />;
}
