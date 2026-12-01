import { forwardRef } from 'react';

export const Select = forwardRef(function Select(
  { error = false, className = '', children, ...props },
  ref
) {
  return (
    <select
      ref={ref}
      aria-invalid={Boolean(error)}
      className={`h-11 w-full rounded-lg border bg-surface px-3.5 text-base text-fg transition-colors focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:bg-surface-subtle ${
        error
          ? 'border-status-danger-fg focus:border-status-danger-fg'
          : 'border-border-strong focus:border-brand'
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
});
