import { forwardRef } from 'react';

export const Input = forwardRef(function Input(
  { error = false, className = '', ...props },
  ref
) {
  return (
    <input
      ref={ref}
      aria-invalid={Boolean(error)}
      className={`h-11 w-full rounded-lg border bg-surface px-3.5 text-base text-fg placeholder:text-fg-muted transition-colors focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-fg-muted ${
        error
          ? 'border-status-danger-fg focus:border-status-danger-fg'
          : 'border-border-strong focus:border-brand'
      } ${className}`}
      {...props}
    />
  );
});
