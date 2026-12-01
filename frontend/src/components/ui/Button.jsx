const VARIANT_CLASSES = {
  primary:
    'bg-brand text-brand-fg border-transparent shadow-sm shadow-brand/20 hover:bg-brand-hover',
  navy: 'bg-[#0b1d35] text-white border-white/10 shadow-sm hover:bg-[#132b4c]',
  secondary:
    'bg-surface text-fg border-border-strong shadow-2xs hover:border-brand/40 hover:bg-surface-subtle',
  ghost:
    'bg-transparent text-fg-secondary border-transparent hover:bg-surface-subtle hover:text-fg',
  destructive:
    'bg-status-danger-fg text-white border-transparent shadow-xs hover:opacity-90',
};

const SIZE_CLASSES = {
  sm: 'h-9 px-3.5 text-xs font-semibold',
  md: 'h-10 sm:h-11 px-4 text-sm font-semibold',
  lg: 'h-11 sm:h-12 px-6 text-sm sm:text-base font-bold',
};

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border transition-all duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : null}
      {children}
    </button>
  );
}
