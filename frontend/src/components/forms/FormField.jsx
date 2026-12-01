import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function FormField({ id, label, hint = null, error = null, required = false, children }) {
  const { t } = useTranslation();

  // Support Zod messages formatted as "validation:KEY" or direct strings
  const resolvedError = error
    ? error.startsWith('validation:') || error.startsWith('errors:')
      ? t(error)
      : error
    : null;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={id} className="block text-sm font-medium text-fg-secondary">
          {label}
          {required ? <span className="ms-1 text-status-danger-fg">*</span> : null}
        </label>
      ) : null}

      {hint ? <p className="text-xs text-fg-muted">{hint}</p> : null}

      {children}

      {resolvedError ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-status-danger-fg">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{resolvedError}</span>
        </p>
      ) : null}
    </div>
  );
}
