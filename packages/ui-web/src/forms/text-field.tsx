import { clsx } from 'clsx';
import { useId, type InputHTMLAttributes, type Ref } from 'react';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  ref?: Ref<HTMLInputElement>;
}

/**
 * Spec §9.1 field anatomy: label + required marker + control + helper + error.
 * Error styling takes precedence; hint and error are both referenced via
 * aria-describedby when present.
 */
export function TextField({
  label,
  hint,
  error,
  id,
  required,
  className,
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const describedBy =
    [hint ? `${inputId}-hint` : undefined, error ? `${inputId}-error` : undefined]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-800">
        {label}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <input
        suppressHydrationWarning
        id={inputId}
        required={required}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={clsx(
          'h-[var(--control-height-input)] min-w-0 rounded-md border bg-[var(--control-bg,var(--surface))] px-3 text-sm text-[var(--text-primary)] shadow-sm placeholder:text-[var(--text-muted)]',
          'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--focus-ring)]',
          'disabled:cursor-not-allowed disabled:bg-[var(--surface-secondary)]',
          error ? 'border-danger' : 'border-[var(--border-default)]',
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${inputId}-hint`} className="text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
