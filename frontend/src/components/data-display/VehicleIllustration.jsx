export function VehicleIllustration({ code = 3, className = '', studio = true }) {
  const numCode = Number(code) || 3;

  const renderSvg = () => {
    switch (numCode) {
      case 1:
        // Light Motorcycle / Urban Scooter
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="110" cy="96" rx="76" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Wheels */}
            <circle cx="56" cy="78" r="17" fill="#1e293b" />
            <circle cx="56" cy="78" r="9" fill="#94a3b8" />
            <circle cx="162" cy="78" r="17" fill="#1e293b" />
            <circle cx="162" cy="78" r="9" fill="#94a3b8" />
            {/* Body */}
            <path
              d="M52 74 C56 54, 78 50, 96 54 L126 72 L148 42 L136 36 L142 30 L160 36 L166 64 L144 78 L62 78 Z"
              fill="#e11d48"
            />
            <path d="M74 52 C86 46, 106 46, 114 54 L98 58 Z" fill="#0f172a" />
            {/* Windscreen & Headlamp */}
            <path d="M145 34 L156 18 C162 20, 165 26, 162 36 Z" fill="#38bdf8" fillOpacity="0.65" />
            <circle cx="164" cy="46" r="4.5" fill="#fef08a" />
            {/* Chrome accent */}
            <path d="M68 72 L124 72" stroke="#f8fafc" strokeWidth="3" strokeLinecap="round" />
          </svg>
        );

      case 2:
        // Heavy Sport Motorcycle
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="110" cy="96" rx="82" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Rear & Front Tires */}
            <circle cx="52" cy="76" r="19" fill="#0f172a" />
            <circle cx="52" cy="76" r="11" stroke="#cbd5e1" strokeWidth="3" />
            <circle cx="166" cy="76" r="19" fill="#0f172a" />
            <circle cx="166" cy="76" r="11" stroke="#cbd5e1" strokeWidth="3" />
            {/* Exhaust & Engine block */}
            <path d="M48 74 L98 66 L104 78 L46 80 Z" fill="#475569" />
            <rect x="92" y="56" width="30" height="20" rx="4" fill="#334155" />
            {/* Sport Fairing & Tank */}
            <path
              d="M44 46 L84 52 L106 38 C122 34, 142 38, 158 48 L174 60 L152 68 L124 62 L86 64 Z"
              fill="#dc2626"
            />
            <path d="M72 48 L98 50 L106 42 L80 42 Z" fill="#0f172a" />
            <path d="M138 38 L156 26 C165 30, 170 38, 168 46 Z" fill="#38bdf8" fillOpacity="0.65" />
            <path d="M150 56 L166 76" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="171" cy="55" r="4" fill="#fef08a" />
          </svg>
        );

      case 4:
        // Taxi / Limousine
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="110" cy="95" rx="88" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Roof Taxi Sign */}
            <rect x="96" y="21" width="28" height="10" rx="3" fill="#f59e0b" />
            <rect x="101" y="24" width="18" height="4" rx="1.5" fill="#fef3c7" />
            {/* Car Body */}
            <path
              d="M24 68 C24 58, 34 54, 48 52 L72 34 C82 30, 128 30, 142 36 L168 52 C184 54, 196 60, 196 70 L196 80 C196 83, 193 85, 188 85 L32 85 C27 85, 24 83, 24 80 Z"
              fill="#0f172a"
            />
            {/* White/Amber Taxi Band */}
            <rect x="30" y="62" width="160" height="7" rx="2" fill="#f59e0b" />
            {/* Windows */}
            <path d="M76 37 L106 37 L106 51 L56 51 Z" fill="#bae6fd" fillOpacity="0.85" />
            <path d="M112 37 L138 38 L160 51 L112 51 Z" fill="#bae6fd" fillOpacity="0.85" />
            {/* Lights */}
            <rect x="184" y="58" width="10" height="6" rx="2" fill="#fef08a" />
            <rect x="25" y="58" width="8" height="6" rx="2" fill="#ef4444" />
            {/* Wheels */}
            <circle cx="62" cy="82" r="15" fill="#1e293b" />
            <circle cx="62" cy="82" r="8" fill="#cbd5e1" />
            <circle cx="158" cy="82" r="15" fill="#1e293b" />
            <circle cx="158" cy="82" r="8" fill="#cbd5e1" />
          </svg>
        );

      case 5:
        // Agricultural Tractor
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="112" cy="97" rx="82" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Exhaust Pipe */}
            <path d="M138 48 L138 22 L144 18" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
            {/* Cabin */}
            <path d="M56 22 L112 22 L118 54 L52 54 Z" fill="#0f294a" />
            <path d="M62 27 L107 27 L112 50 L58 50 Z" fill="#bae6fd" fillOpacity="0.8" />
            <rect x="52" y="18" width="66" height="6" rx="3" fill="#dc2626" />
            {/* Engine Hood */}
            <path d="M112 46 L168 48 C174 48, 178 53, 178 60 L178 74 L112 74 Z" fill="#dc2626" />
            <rect x="122" y="55" width="42" height="6" rx="2" fill="#fee2e2" fillOpacity="0.6" />
            {/* Giant Rear Wheel & Front Wheel */}
            <circle cx="72" cy="72" r="25" fill="#0f172a" />
            <circle cx="72" cy="72" r="13" fill="#f59e0b" />
            <circle cx="158" cy="80" r="16" fill="#0f172a" />
            <circle cx="158" cy="80" r="8" fill="#f59e0b" />
          </svg>
        );

      case 6:
        // Passenger Coach Bus
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="110" cy="96" rx="92" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Bus Shell */}
            <rect x="20" y="26" width="180" height="58" rx="10" fill="#0f294a" />
            {/* Crimson Express Stripe */}
            <path d="M20 62 L200 56 L200 66 L20 70 Z" fill="#e11d48" />
            {/* Panoramic Windows */}
            <rect x="28" y="33" width="32" height="20" rx="3" fill="#bae6fd" fillOpacity="0.85" />
            <rect x="65" y="33" width="32" height="20" rx="3" fill="#bae6fd" fillOpacity="0.85" />
            <rect x="102" y="33" width="32" height="20" rx="3" fill="#bae6fd" fillOpacity="0.85" />
            <rect x="139" y="33" width="28" height="20" rx="3" fill="#bae6fd" fillOpacity="0.85" />
            <path d="M172 33 L194 33 C197 33, 199 36, 199 40 L199 56 L172 56 Z" fill="#7dd3fc" />
            {/* Lights */}
            <rect x="192" y="68" width="7" height="6" rx="2" fill="#fef08a" />
            <rect x="20" y="68" width="5" height="8" rx="1.5" fill="#ef4444" />
            {/* Wheels */}
            <circle cx="60" cy="84" r="14" fill="#0f172a" />
            <circle cx="60" cy="84" r="7" fill="#cbd5e1" />
            <circle cx="158" cy="84" r="14" fill="#0f172a" />
            <circle cx="158" cy="84" r="7" fill="#cbd5e1" />
          </svg>
        );

      case 7:
        // Heavy Transport Semi-Truck
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="110" cy="96" rx="94" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Cargo Trailer */}
            <rect x="16" y="24" width="116" height="54" rx="6" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="26" y="46" width="96" height="8" rx="2" fill="#e11d48" />
            {/* Tractor Cab */}
            <path
              d="M136 34 L168 34 C174 34, 180 38, 184 46 L198 56 C201 58, 203 62, 203 67 L203 80 L136 80 Z"
              fill="#0f294a"
            />
            <path d="M156 40 L176 40 L185 54 L156 54 Z" fill="#bae6fd" fillOpacity="0.88" />
            <rect x="195" y="64" width="7" height="7" rx="2" fill="#fef08a" />
            {/* Chassis bar */}
            <rect x="24" y="77" width="176" height="5" rx="2" fill="#334155" />
            {/* Multi-Axle Wheels */}
            <circle cx="44" cy="84" r="13" fill="#0f172a" />
            <circle cx="44" cy="84" r="6" fill="#cbd5e1" />
            <circle cx="76" cy="84" r="13" fill="#0f172a" />
            <circle cx="76" cy="84" r="6" fill="#cbd5e1" />
            <circle cx="174" cy="84" r="14" fill="#0f172a" />
            <circle cx="174" cy="84" r="6.5" fill="#cbd5e1" />
          </svg>
        );

      case 3:
      default:
        // Modern Private Sedan Car
        return (
          <svg viewBox="0 0 220 110" fill="none" className="h-full w-full" aria-hidden="true">
            <ellipse cx="110" cy="95" rx="88" ry="6" fill="currentColor" className="text-slate-900/12 dark:text-black/35" />
            {/* Aerodynamic Sedan Body */}
            <path
              d="M22 68 C22 58, 34 53, 50 51 L76 33 C88 28, 130 28, 145 35 L170 51 C186 53, 198 59, 198 70 L198 80 C198 83, 195 85, 190 85 L30 85 C25 85, 22 83, 22 80 Z"
              fill="#e11d48"
            />
            {/* Lower Rocker Trim */}
            <path d="M36 78 L184 78" stroke="#881337" strokeWidth="3" strokeLinecap="round" />
            {/* Cabin Glass */}
            <path d="M78 35 L108 35 L108 50 L56 50 Z" fill="#0f172a" />
            <path d="M114 35 L140 37 L163 50 L114 50 Z" fill="#0f172a" />
            <path d="M81 37 L106 37 L106 48 L62 48 Z" fill="#bae6fd" fillOpacity="0.82" />
            <path d="M116 37 L138 39 L158 48 L116 48 Z" fill="#bae6fd" fillOpacity="0.82" />
            {/* LED Headlights & Taillights */}
            <path d="M183 58 L196 60 L195 66 L181 64 Z" fill="#fef08a" />
            <rect x="23" y="57" width="9" height="6" rx="2" fill="#fecdd3" />
            {/* Alloy Wheels */}
            <circle cx="62" cy="82" r="15.5" fill="#0f172a" />
            <circle cx="62" cy="82" r="8.5" fill="#e2e8f0" />
            <circle cx="62" cy="82" r="3" fill="#e11d48" />
            <circle cx="158" cy="82" r="15.5" fill="#0f172a" />
            <circle cx="158" cy="82" r="8.5" fill="#e2e8f0" />
            <circle cx="158" cy="82" r="3" fill="#e11d48" />
          </svg>
        );
    }
  };

  if (!studio) {
    return <div className={`rtl:-scale-x-100 ${className}`}>{renderSvg()}</div>;
  }

  return (
    <div
      className={`relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle/80 bg-gradient-to-b from-surface-subtle/80 via-surface to-surface-subtle/50 px-4 py-2 ${className}`}
    >
      <span
        aria-hidden="true"
        dir="ltr"
        className="pointer-events-none absolute end-3 top-2 select-none font-mono-code text-3xl font-black text-fg/6"
      >
        0{numCode}
      </span>
      <div className="h-28 w-52 transition-transform duration-300 group-hover:scale-105 rtl:-scale-x-100">
        {renderSvg()}
      </div>
    </div>
  );
}
