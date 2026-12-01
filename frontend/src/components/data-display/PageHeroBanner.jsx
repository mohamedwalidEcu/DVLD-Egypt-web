import { CheckCircle2, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PageHeroBanner({
  eyebrow = '',
  EyebrowIcon = null,
  title,
  accentTitle = '',
  subtitle = '',
  breadcrumbs = [],
  highlights = [],
  actions = null,
  image = '/images/hero-boulevard.jpg',
  compact = false,
  className = '',
}) {
  return (
    <section
      className={`no-print relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-br from-slate-50 via-white to-rose-50/40 text-fg shadow-sm dark:border-white/10 dark:bg-[#081529] dark:from-[#081529] dark:via-[#081529] dark:to-[#081529] dark:text-white dark:shadow-lg ${
        compact ? 'px-5 py-6 sm:px-8 sm:py-7' : 'px-6 py-10 sm:px-10 sm:py-12'
      } ${className}`}
    >
      {/* Photographic or Architectural Background */}
      {image ? (
        <img
          src={image}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-8 mix-blend-luminosity dark:opacity-22"
        />
      ) : null}

      {/* Civic Gradient Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/95 via-white/88 to-slate-50/70 rtl:bg-gradient-to-l dark:from-[#071326]/96 dark:via-[#0a1c38]/90 dark:to-[#0f294a]/78"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -end-20 -top-24 h-64 w-64 rounded-full bg-brand/10 blur-3xl dark:bg-brand-crimson/20"
      />

      <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-2xl space-y-2.5">
          {breadcrumbs.length > 0 ? (
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-1.5 text-xs text-fg-muted dark:text-slate-300"
            >
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5">
                  {idx > 0 ? (
                    <ChevronRight className="h-3.5 w-3.5 text-fg-muted dark:text-slate-400 rtl:-scale-x-100" />
                  ) : null}
                  {crumb.to ? (
                    <Link to={crumb.to} className="transition-colors hover:text-brand dark:hover:text-white">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-semibold text-fg dark:text-white">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
          ) : null}

          {eyebrow ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1 text-xs font-semibold text-brand shadow-2xs backdrop-blur-xs dark:border-white/15 dark:bg-white/10 dark:text-amber-300">
              {EyebrowIcon ? <EyebrowIcon className="h-3.5 w-3.5 text-brand dark:text-rose-400" /> : null}
              <span>{eyebrow}</span>
            </span>
          ) : null}

          <h1
            className={`font-extrabold tracking-tight text-fg dark:text-white ${
              compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            <span>{title}</span>
            {accentTitle ? (
              <>
                {' '}
                <span className="text-brand dark:text-rose-400">{accentTitle}</span>
              </>
            ) : null}
          </h1>

          {subtitle ? (
            <p className="max-w-xl text-sm leading-relaxed text-fg-secondary dark:text-slate-200/90 sm:text-base">
              {subtitle}
            </p>
          ) : null}

          {actions ? <div className="flex flex-wrap items-center gap-3 pt-2">{actions}</div> : null}
        </div>

        {highlights.length > 0 ? (
          <div className="flex flex-col gap-2 lg:min-w-64 lg:items-end">
            <div className="w-full space-y-2 rounded-xl border border-border-subtle bg-surface/90 p-3.5 backdrop-blur-xs dark:border-white/12 dark:bg-white/7 lg:w-auto lg:min-w-64">
              {highlights.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2.5 text-xs font-medium text-fg dark:text-slate-100"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success-fg dark:text-emerald-400" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
