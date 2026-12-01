export function Card({ className = '', children }) {
  return (
    <div
      className={`rounded-2xl border border-border-subtle bg-surface shadow-xs transition-shadow ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action = null, className = '' }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4 sm:px-6 ${className}`}
    >
      <div>
        {title ? <h2 className="text-lg font-bold text-fg">{title}</h2> : null}
        {subtitle ? <p className="mt-0.5 text-xs sm:text-sm text-fg-muted">{subtitle}</p> : null}
      </div>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`p-5 sm:p-6 ${className}`}>{children}</div>;
}
