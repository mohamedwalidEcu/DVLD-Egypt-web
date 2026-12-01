import { forwardRef } from 'react';
import { toAsciiDigits } from '../../lib/validators/egyptianNationalId.js';
import { Input } from '../ui/Input.jsx';

/**
 * LTR-isolated Egyptian mobile input with fixed +20 country indicator.
 */
export const EgyptianPhoneInput = forwardRef(function EgyptianPhoneInput(
  { onChange, className = '', ...props },
  ref
) {
  const handleChange = (e) => {
    const normalized = toAsciiDigits(e.target.value);
    if (onChange) {
      e.target.value = normalized;
      onChange(e);
    }
  };

  return (
    <div dir="ltr" className="flex items-center">
      <span className="inline-flex h-11 items-center rounded-s-lg border border-e-0 border-border-strong bg-surface-subtle px-3 text-sm font-medium text-fg-secondary font-mono-code">
        +20
      </span>
      <Input
        ref={ref}
        dir="ltr"
        inputMode="tel"
        onChange={handleChange}
        className={`rounded-s-none font-mono-code text-start ${className}`}
        {...props}
      />
    </div>
  );
});
