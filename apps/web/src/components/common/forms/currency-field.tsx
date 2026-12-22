'use client';

import { SelectField, type SelectFieldOption } from '@kbuddy/ui-web';
import { CURRENCIES } from '@/lib/preferences';

const OPTIONS: SelectFieldOption[] = CURRENCIES.map((c) => ({
  value: c.code,
  label: `${c.code} — ${c.name}`,
  detail: c.symbol,
}));

/** Currency picker bound to the shared CURRENCIES list — controlled, use via Controller. */
export function CurrencyField({
  label,
  value,
  onValueChange,
  error,
  required,
  emptyLabel,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string;
  required?: boolean;
  /** When set, prepends an empty option (e.g. "Default") for optional currency fields. */
  emptyLabel?: string;
}) {
  const options = [...(emptyLabel ? [{ value: '', label: emptyLabel }] : []), ...OPTIONS];
  const withCustom =
    value && !options.some((o) => o.value === value)
      ? [{ value, label: value, detail: 'Custom' }, ...options]
      : options;
  return (
    <SelectField
      label={label}
      required={required}
      value={value}
      onValueChange={(v) => onValueChange(v.toUpperCase())}
      error={error}
      placeholder={emptyLabel ?? 'Select…'}
      options={withCustom}
    />
  );
}
