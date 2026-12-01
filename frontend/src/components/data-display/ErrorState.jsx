import { useTranslation } from 'react-i18next';
import { Alert } from '../ui/Alert.jsx';
import { Button } from '../ui/Button.jsx';

export function ErrorState({ error, onRetry = null }) {
  const { t } = useTranslation();
  const code = error?.code || 'INTERNAL_ERROR';

  return (
    <Alert tone="danger" title={t('states.errorTitle')}>
      <p className="mt-1">{t(`errors:${code}`)}</p>
      {error?.requestId ? (
        <p className="mt-1 text-xs opacity-80 font-mono-code">
          {t('states.requestId')}: {error.requestId}
        </p>
      ) : null}
      {onRetry ? (
        <div className="mt-3">
          <Button size="sm" variant="secondary" onClick={onRetry}>
            {t('actions.retry')}
          </Button>
        </div>
      ) : null}
    </Alert>
  );
}
