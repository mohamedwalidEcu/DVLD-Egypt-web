import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';

const TONE_STYLES = {
  info: {
    box: 'border-status-info-fg/30 bg-status-info-bg text-status-info-fg',
    Icon: Info,
  },
  success: {
    box: 'border-status-success-fg/30 bg-status-success-bg text-status-success-fg',
    Icon: CheckCircle2,
  },
  warning: {
    box: 'border-status-warning-fg/30 bg-status-warning-bg text-status-warning-fg',
    Icon: TriangleAlert,
  },
  danger: {
    box: 'border-status-danger-fg/30 bg-status-danger-bg text-status-danger-fg',
    Icon: AlertCircle,
  },
};

export function Alert({ tone = 'info', title = null, children, className = '' }) {
  const { box, Icon } = TONE_STYLES[tone] || TONE_STYLES.info;
  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${box} ${className}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}
