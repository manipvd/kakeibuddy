import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import { ACCOUNT_TYPES, type AccountType } from '@kbuddy/types';
import { Card, Muted } from '../components/ui';
import { Button, Chip, ChipRow, Field, FormError, Input } from '../components/forms';
import { formatMinor, parseMinor } from '../lib/money';
import { useLocal } from '../lib/store';

const TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Cash',
  wallet: 'Wallet',
  checking: 'Checking',
  savings: 'Savings',
  credit_card: 'Credit card',
  debit_card: 'Debit card',
  prepaid_card: 'Prepaid card',
  digital_wallet: 'Digital wallet',
  investment: 'Investment',
  fixed_deposit: 'Fixed deposit',
  recurring_deposit: 'Recurring deposit',
  retirement: 'Retirement',
  crypto: 'Crypto',
  loan: 'Loan',
  credit_line: 'Credit line',
  mortgage: 'Mortgage',
  real_estate: 'Real estate',
  provident_fund: 'Provident fund',
  bnpl: 'BNPL',
  foreign_currency: 'Foreign currency',
  joint: 'Joint',
  business: 'Business',
  other: 'Other',
};

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'SGD', 'AUD', 'CAD'];

export default function AccountFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { accounts, createAccount, updateAccount } = useLocal();
  const existing = useMemo(() => accounts.find((a) => a.id === id), [accounts, id]);
  const isEdit = !!existing;

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<AccountType>(existing?.type ?? 'checking');
  const [institution, setInstitution] = useState(existing?.institution ?? '');
  const [currency, setCurrency] = useState(existing?.currency ?? 'USD');
  const [openingBalance, setOpeningBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState(
    existing?.creditLimitMinor ? (existing.creditLimitMinor / 100).toFixed(2) : '',
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [includeInNetWorth, setIncludeInNetWorth] = useState(existing?.includeInNetWorth ?? true);
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setError(null);
    if (!name.trim()) {
      setError('Name is required');
      return;
    }
    const limitMinor = creditLimit.trim() ? parseMinor(creditLimit) : null;
    if (creditLimit.trim() && limitMinor === null) {
      setError('Credit limit must be a positive amount');
      return;
    }
    setSaving(true);
    try {
      if (isEdit && existing) {
        await updateAccount(existing.id, {
          name: name.trim(),
          type,
          institution: institution.trim() || null,
          currency,
          creditLimitMinor: type === 'credit_card' ? limitMinor : null,
          notes: notes.trim() || null,
          includeInNetWorth,
          isActive,
        });
      } else {
        await createAccount({
          name: name.trim(),
          type,
          institution: institution.trim() || null,
          currency,
          balanceMinor: parseMinor(openingBalance) ?? 0,
          creditLimitMinor: type === 'credit_card' ? limitMinor : null,
          notes: notes.trim() || null,
          includeInNetWorth,
        });
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>{isEdit ? 'Edit account' : 'New account'}</Text>
        <View style={styles.spacer} />
      </View>

      <Card style={styles.form}>
        <Field label="Name">
          <Input value={name} onChangeText={setName} placeholder="e.g. HDFC Savings" />
        </Field>

        <Field label="Type">
          <ChipRow>
            {ACCOUNT_TYPES.map((t) => (
              <Chip key={t} label={TYPE_LABELS[t]} active={type === t} onPress={() => setType(t)} />
            ))}
          </ChipRow>
        </Field>

        <Field label="Institution (optional)">
          <Input value={institution} onChangeText={setInstitution} placeholder="e.g. HDFC Bank" />
        </Field>

        <Field label="Currency">
          <ChipRow>
            {CURRENCIES.map((c) => (
              <Chip key={c} label={c} active={currency === c} onPress={() => setCurrency(c)} />
            ))}
          </ChipRow>
        </Field>

        {isEdit ? (
          <Field label="Current balance">
            <Muted>{formatMinor(existing.balanceMinor, existing.currency)}</Muted>
            <Muted>Balance changes through transactions, not edits.</Muted>
          </Field>
        ) : (
          <Field label="Opening balance (optional)">
            <Input
              value={openingBalance}
              onChangeText={setOpeningBalance}
              placeholder="0.00"
              keyboardType="decimal-pad"
            />
          </Field>
        )}

        {type === 'credit_card' ? (
          <Field label="Credit limit (optional)">
            <Input
              value={creditLimit}
              onChangeText={setCreditLimit}
              placeholder="0.00"
              keyboardType="decimal-pad"
            />
          </Field>
        ) : null}

        <Field label="Notes (optional)">
          <Input value={notes} onChangeText={setNotes} multiline />
        </Field>

        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Include in net worth</Text>
          <Switch value={includeInNetWorth} onValueChange={setIncludeInNetWorth} />
        </View>

        {isEdit ? (
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Active</Text>
            <Switch value={isActive} onValueChange={setIsActive} />
          </View>
        ) : null}

        <FormError>{error}</FormError>
        <Button
          label={saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create account'}
          onPress={() => void save()}
          disabled={saving}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing['3xl'] },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: { color: colors.brand[600], fontWeight: fontWeights.semibold },
  title: {
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.bold,
    color: colors.neutral[900],
  },
  spacer: { width: 48 },
  form: { gap: spacing.lg },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLabel: { fontSize: fontSizes.md, color: colors.neutral[800] },
});
