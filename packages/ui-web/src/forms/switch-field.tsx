'use client';

import type { ReactNode } from 'react';

/** Immediate binary toggle — spec §12.6. Not for multi-choice options. */
export function SwitchField({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-700 has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`bf-switch ${checked ? 'on' : ''}`}
      >
        <span className="bf-switch-thumb" />
      </button>
      <span className="min-w-0">
        {label}
        {hint && <span className="block text-xs font-normal text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}
