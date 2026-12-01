import { AlertCircle, CheckCircle2, Clock, Info, MinusCircle } from 'lucide-react';
import { STATUS_TONES } from '../../constants/statuses.js';

const TONE_MAP = {
  success: {
    classes: 'bg-status-success-bg text-status-success-fg',
    Icon: CheckCircle2,
  },
  warning: {
    classes: 'bg-status-warning-bg text-status-warning-fg',
    Icon: Clock,
  },
  info: {
    classes: 'bg-status-info-bg text-status-info-fg',
    Icon: Info,
  },
  danger: {
    classes: 'bg-status-danger-bg text-status-danger-fg',
    Icon: AlertCircle,
  },
  neutral: {
    classes: 'bg-status-neutral-bg text-status-neutral-fg',
    Icon: MinusCircle,
  },
};

export function StatusBadge({ status, label, className = '' }) {
  const tone = STATUS_TONES[status] || 'neutral';
  const { classes, Icon } = TONE_MAP[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${classes} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
