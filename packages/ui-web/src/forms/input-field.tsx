'use client';

import type { InputHTMLAttributes, ReactNode } from 'react';
import { FormField } from './form-field.js';

/** Bare <input suppressHydrationWarning className="bf-input"> wrapped in the spec field anatomy. */
export function InputField({
  label,
  error,
  hint,
  required,
  id,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: ReactNode;
}) {
  return (
    <FormField
      label={label}
      required={required}
      hint={hint}
      error={error}
      htmlFor={id}
      className={className}
    >
      {(ids) => (
        <input
          suppressHydrationWarning
          {...props}
          id={ids.id}
          aria-invalid={ids.invalid}
          aria-describedby={ids.describedBy}
          aria-required={required || undefined}
          className="bf-input"
        />
      )}
    </FormField>
  );
}
