import { FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function EmptyState({ title = null, description = null, action = null }) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface p-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-subtle text-fg-muted">
        <FolderOpen className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-fg">
        {title || t('states.emptyTitle')}
      </h3>
      <p className="mt-1 max-w-md text-sm text-fg-muted">
        {description || t('states.emptyDescription')}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
