'use client';

import { Check, ChevronDown, X } from 'lucide-react';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { FormField } from './form-field.js';

export interface ComboboxOption {
  value: string;
  label: string;
  detail?: string;
}

/** Spec §12.2 — search or pick from a larger dataset; keyboard navigable. */
export function ComboboxField({
  label,
  options,
  value,
  onChange,
  placeholder = 'Search…',
  emptyText = 'No matches',
  error,
  hint,
  required,
  disabled,
  onQueryChange,
  filterOptions = true,
  allowCustomValue = false,
  customValueLabel,
  isCustomValueAllowed,
}: {
  label: string;
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  onQueryChange?: (query: string) => void;
  filterOptions?: boolean;
  allowCustomValue?: boolean;
  customValueLabel?: (value: string) => string;
  isCustomValueAllowed?: (value: string) => boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !filterOptions) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.detail?.toLowerCase().includes(q),
    );
  }, [options, query, filterOptions]);
  const customQuery = query.trim();
  const customOption =
    allowCustomValue &&
    customQuery &&
    !options.some((o) => o.value === customQuery) &&
    (isCustomValueAllowed?.(customQuery) ?? true)
      ? {
          value: customQuery,
          label: customValueLabel?.(customQuery) ?? `Add “${customQuery}”`,
          detail: 'Custom value',
        }
      : null;
  const visibleOptions = customOption ? [...filtered, customOption] : filtered;

  const commit = (v: string) => {
    onChange(v);
    setOpen(false);
    setQuery('');
    onQueryChange?.('');
  };

  return (
    <FormField label={label} required={required} hint={hint} error={error}>
      {(ids) => (
        <div className="bf-combobox">
          <input
            suppressHydrationWarning
            ref={inputRef}
            id={ids.id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={
              open && visibleOptions.length ? `${listId}-${active}` : undefined
            }
            aria-invalid={ids.invalid}
            aria-describedby={ids.describedBy}
            className="bf-input"
            placeholder={selected ? selected.label : placeholder}
            value={open ? query : (selected?.label ?? query)}
            disabled={disabled}
            onFocus={() => {
              setOpen(true);
              setQuery('');
              onQueryChange?.('');
              setActive(0);
            }}
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onChange={(e) => {
              setQuery(e.target.value);
              onQueryChange?.(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, visibleOptions.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                const opt = visibleOptions[active];
                if (open && opt) commit(opt.value);
                else setOpen(true);
              } else if (e.key === 'Escape') {
                setOpen(false);
                setQuery('');
              }
            }}
          />
          {value && !disabled && (
            <button
              type="button"
              aria-label="Clear"
              className="bf-combobox-clear"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange('');
                inputRef.current?.focus();
              }}
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown size={15} className="bf-combobox-chev" aria-hidden="true" />
          {open && !disabled && (
            <ul role="listbox" id={listId} className="bf-combobox-list">
              {visibleOptions.length ? (
                visibleOptions.slice(0, 50).map((o, i) => (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={o.value === value}
                    className={i === active ? 'active' : ''}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commit(o.value);
                    }}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{o.label}</span>
                      {o.detail && (
                        <span className="block truncate text-xs text-slate-500">{o.detail}</span>
                      )}
                    </span>
                    {o.value === value && (
                      <Check size={15} className="text-[var(--action-primary)]" />
                    )}
                  </li>
                ))
              ) : (
                <li className="empty">{emptyText}</li>
              )}
            </ul>
          )}
        </div>
      )}
    </FormField>
  );
}
