'use client';

import type { InputHTMLAttributes, ReactNode } from 'react';

/** Single checkbox with adjacent label — spec §12.5. */
export function CheckboxField({
  label,
  hint,
  error,
  id,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; hint?: ReactNode; error?: string }) {
  return (
    <div>
      <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
        <input
          suppressHydrationWarning
          type="checkbox"
          id={id}
          aria-invalid={error ? true : undefined}
          className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[var(--action-primary)]"
          {...props}
        />
        <span>{label}</span>
      </label>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 pl-[26px] text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}
