'use client';

import { Card, SelectField } from '@kbuddy/ui-web';
import { THEME_OPTIONS, useThemePreference } from '@/lib/preferences';

export function AppearanceSection() {
  const [theme, setTheme] = useThemePreference();
  return (
    <Card>
      <div className="flex max-w-md flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500">Choose how KakeiBuddy looks on this device.</p>
        </div>
        <SelectField
          label="Theme"
          options={THEME_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          value={theme}
          onValueChange={(v) => setTheme(v)}
          hint={theme === 'system' ? 'Follows your operating system setting.' : undefined}
        />
      </div>
    </Card>
  );
}
