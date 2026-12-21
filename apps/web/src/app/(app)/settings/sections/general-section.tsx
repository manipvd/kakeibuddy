'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, SelectField, useToast, type SelectFieldOption } from '@kbuddy/ui-web';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { usePortal } from '@/components/portal-shell';
import { CURRENCIES, LOCALES, useBaseCurrency, useLocalePreference } from '@/lib/preferences';

export function GeneralSection() {
  const { organizationId, workspaceId } = usePortal();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [locale, setLocalePref] = useLocalePreference();
  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.users.me() });
  const currentLocale = locale || me.data?.locale || 'en';
  const [baseCurrency, setBaseCurrency] = useBaseCurrency(organizationId, workspaceId);

  const saveLocale = useMutation({
    mutationFn: (code: string) => api.users.updateMe({ locale: code }),
    onSuccess: (profile) => {
      setLocalePref(profile.locale);
      queryClient.setQueryData(queryKeys.me, profile);
      toast('Language preference saved.', { tone: 'success' });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const localeOptions = LOCALES.map((l) => ({
    value: l.code,
    label: `${l.flag} ${l.nativeName}`,
    detail: l.name,
  }));
  const currencyOptions: SelectFieldOption[] = CURRENCIES.map((c) => ({
    value: c.code,
    label: `${c.flag} ${c.code} — ${c.name}`,
    detail: c.symbol,
  }));
  // A stored code outside the curated list still shows as an option.
  if (baseCurrency && !currencyOptions.some((o) => o.value === baseCurrency)) {
    currencyOptions.unshift({ value: baseCurrency, label: baseCurrency, detail: 'Custom' });
  }

  return (
    <Card>
      <div className="flex max-w-md flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">General</h2>
          <p className="mt-1 text-sm text-slate-500">
            Language and currency preferences for this workspace.
          </p>
        </div>
        <SelectField
          label="Language & region"
          options={localeOptions}
          value={currentLocale}
          onValueChange={(v) => saveLocale.mutate(v)}
          disabled={saveLocale.isPending}
          hint="Formats dates and amounts. The interface is currently English-only."
        />
        <SelectField
          label="Base currency"
          options={currencyOptions}
          value={baseCurrency}
          onValueChange={(v) => setBaseCurrency(v)}
          placeholder="Default (first account currency)"
          hint="Default currency for new accounts, goals and budgets in this workspace."
        />
      </div>
    </Card>
  );
}
