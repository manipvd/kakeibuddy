'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface SelectMenuOption {
  value: string;
  label: string;
  detail?: string;
}

/**
 * Flowbite-style dropdown menu (spec §20 DropdownMenu) — a button trigger with a
 * floating option list. Uses semantic tokens, not a second theme layer.
 */
export function SelectMenu({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  disabled,
}: {
  label: string;
  value: string;
  options: SelectMenuOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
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
    onChange(v);
    setOpen(false);
  };

  return (
    <div className="bf-menu" ref={rootRef}>
      <button
        type="button"
        className="bf-menu-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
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
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown size={14} className={`bf-menu-chev${open ? ' flip' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label={label} className="bf-menu-list">
          {options.length ? (
            options.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                className={i === active ? 'active' : ''}
                onMouseEnter={() => setActive(i)}
                onClick={() => commit(o.value)}
              >
                <span className="min-w-0">
                  <span className="block truncate">{o.label}</span>
                  {o.detail && (
                    <span className="block truncate text-xs text-slate-500">{o.detail}</span>
                  )}
                </span>
                {o.value === value && <Check size={15} className="bf-menu-check" />}
              </li>
            ))
          ) : (
            <li className="empty">Nothing to select</li>
          )}
        </ul>
      )}
    </div>
  );
}
