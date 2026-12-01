import { forwardRef } from 'react';
import { toAsciiDigits } from '../../lib/validators/egyptianNationalId.js';
import { Input } from '../ui/Input.jsx';

/**
 * 14-digit LTR-isolated National ID input that converts Arabic-Indic digits automatically.
 */
export const NationalIdInput = forwardRef(function NationalIdInput(
  { onChange, value, className = '', ...props },
  ref
) {
  const handleChange = (e) => {
    const normalized = toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 14);
    if (onChange) {
      e.target.value = normalized;
      onChange(e);
    }
  };

  return (
    <Input
      ref={ref}
      dir="ltr"
      inputMode="numeric"
      maxLength={14}
      value={value}
      onChange={handleChange}
      className={`font-mono-code text-start tracking-wider ${className}`}
      {...props}
    />
  );
});
