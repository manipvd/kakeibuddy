'use client';

import { clsx } from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FormField } from './form-field.js';

export interface SelectFieldOption {
  value: string;
  label: string;
  detail?: string;
}

/**
 * Menu-based select (spec §12.1) — trigger styled like a text input with a
 * floating option list. Native <select> popups can't be styled per the
 * design system, so selection always renders through the menu.
 */
export function SelectField({
  label,
  options,
  value,
  onValueChange,
  placeholder = 'Select…',
  error,
  hint,
  required,
  disabled,
  id,
  className,
}: {
  label: string;
  options: SelectFieldOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const commit = (v: string) => {
    onValueChange(v);
    setOpen(false);
  };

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
        <div className="relative" ref={rootRef}>
          <button
            type="button"
            id={ids.id}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-invalid={ids.invalid}
            aria-describedby={ids.describedBy}
            aria-required={required || undefined}
            disabled={disabled}
            onClick={() => {
              setOpen(!open);
              setActive(
                Math.max(
                  0,
                  options.findIndex((o) => o.value === value),
                ),
              );
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && open) {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, options.length - 1));
              } else if (e.key === 'ArrowUp' && open) {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter' && open) {
                e.preventDefault();
                const o = options[active];
                if (o) commit(o.value);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
            className={clsx(
              'flex h-[var(--control-height-input)] w-full items-center justify-between gap-2 rounded-md border bg-[var(--control-bg,var(--surface,#fff))] px-3 text-left text-sm text-[var(--text-primary)] shadow-sm',
              'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[color:var(--focus-ring)]',
              'disabled:cursor-not-allowed disabled:bg-[var(--surface-secondary)] disabled:text-[var(--text-disabled)]',
              error ? 'border-danger' : 'border-[var(--border-strong,#cbd5e1)]',
            )}
          >
            <span className={clsx('truncate', !selected && 'text-[var(--text-muted)]')}>
              {selected?.label ?? placeholder}
            </span>
            <ChevronDown
              size={14}
              className={clsx(
                'shrink-0 text-[var(--text-muted)] transition-transform',
                open && 'rotate-180',
              )}
            />
          </button>
          {open && (
            <ul
              role="listbox"
              className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 m-0 max-h-64 list-none overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--surface,#fff)] p-1.5 shadow-[var(--shadow-2)]"
            >
              {options.length ? (
                options.map((o, i) => (
                  <li
                    key={o.value}
                    role="option"
                    aria-selected={o.value === value}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => commit(o.value)}
                    className={clsx(
                      'flex cursor-pointer items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-sm text-[var(--text-primary)]',
                      i === active && 'bg-[var(--selection)]',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{o.label}</span>
                      {o.detail && (
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {o.detail}
                        </span>
                      )}
                    </span>
                    {o.value === value && (
                      <Check size={15} className="shrink-0 text-[var(--action-primary,#4f46e5)]" />
                    )}
                  </li>
                ))
              ) : (
                <li className="px-2.5 py-2 text-sm text-[var(--text-muted)]">Nothing to select</li>
              )}
            </ul>
          )}
        </div>
      )}
    </FormField>
  );
}
