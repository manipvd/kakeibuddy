'use client';

import { FormField } from '@kbuddy/ui-web';

/** Preset swatches offered by ColorField — extend as the palette grows. */
export const COLOR_PRESETS = [
  '#0f766e',
  '#14b8a6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#0ea5e9',
  '#64748b',
  '#334155',
  '#78716c',
  '#a16207',
] as const;

/**
 * Colour swatch picker for account/category/goal `color` fields.
 * Controlled — wire it through react-hook-form `Controller` like SelectField.
 */
export function ColorField({
  label,
  value,
  onValueChange,
  error,
  hint,
  required,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string;
  hint?: string;
  required?: boolean;
}) {
  return (
    <FormField label={label} required={required} hint={hint} error={error}>
      {() => (
        <div className="flex flex-wrap gap-2 pt-1" role="radiogroup" aria-label={label}>
          {COLOR_PRESETS.map((color) => {
            const selected = value.toLowerCase() === color;
            return (
              <button
                key={color}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={color}
                title={color}
                onClick={() => onValueChange(color)}
                className={`h-8 w-8 rounded-full border-2 transition-transform ${
                  selected ? 'scale-110 border-slate-800' : 'border-transparent hover:scale-105'
                }`}
                style={{ backgroundColor: color }}
              />
            );
          })}
        </div>
      )}
    </FormField>
  );
}
