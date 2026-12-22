import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import type { Category, TransactionType } from '@kbuddy/types';
import { Card, Muted } from '../components/ui';
import { Button, Chip, ChipRow, Field, FormError, Input } from '../components/forms';
import { parseMinor } from '../lib/money';
import { useLocal } from '../lib/store';
import { localDate as todayLocal } from '../lib/db';

const TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  refund: 'Refund',
  savings: 'Savings',
  investment: 'Investment',
};

interface SplitDraft {
  key: string;
  categoryId: string;
  amount: string;
}

let splitKey = 0;

export default function TransactionFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const {
    accounts,
    categories,
    transactions,
    createTransaction,
    updateTransaction,
    deleteTransaction,
  } = useLocal();
  const existing = useMemo(() => transactions.find((t) => t.id === id), [transactions, id]);
  const isEdit = !!existing;

  const activeAccounts = accounts.filter((a) => a.isActive);
  const [type, setType] = useState<TransactionType>(existing?.type ?? 'expense');
  const [accountId, setAccountId] = useState(existing?.accountId ?? activeAccounts[0]?.id ?? '');
  const [transferAccountId, setTransferAccountId] = useState(existing?.transferAccountId ?? '');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '');
  const [amount, setAmount] = useState(existing ? (existing.amountMinor / 100).toFixed(2) : '');
  const [occurredOn, setOccurredOn] = useState(existing?.occurredOn ?? todayLocal());
  const [payee, setPayee] = useState(existing?.payee ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [splitting, setSplitting] = useState((existing?.splits.length ?? 0) > 0);
  const [splits, setSplits] = useState<SplitDraft[]>(() =>
    (existing?.splits ?? []).map((s) => ({
      key: `s${splitKey++}`,
      categoryId: s.categoryId,
      amount: (s.amountMinor / 100).toFixed(2),
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const account = activeAccounts.find((a) => a.id === accountId);
  const categoryOptions = useMemo(
    () => categories.filter((c) => c.isActive && (type === 'transfer' ? false : c.type === type)),
    [categories, type],
  );
  const transferTargets = activeAccounts.filter((a) => a.id !== accountId);

  const amountMinor = parseMinor(amount);
  const splitSum = splits.reduce((sum, s) => sum + (parseMinor(s.amount) ?? 0), 0);
  const splitsValid =
    !splitting ||
    (splits.length > 0 &&
      amountMinor !== null &&
      splitSum === amountMinor &&
      splits.every((s) => s.categoryId && parseMinor(s.amount)));

  const shiftDay = (delta: number) => {
    const d = new Date(`${occurredOn}T12:00:00`);
    if (Number.isNaN(d.getTime())) return;
    d.setDate(d.getDate() + delta);
    setOccurredOn(todayLocal(d));
  };

  const save = async () => {
    setError(null);
    if (!accountId) return setError('Choose an account');
    if (type === 'transfer' && !transferAccountId) {
      return setError('Choose a destination account');
    }
    if (amountMinor === null) return setError('Enter a valid amount');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) return setError('Date must be YYYY-MM-DD');
    if (!splitsValid) {
      return setError('Split amounts must add up to the transaction amount');
    }
    setSaving(true);
    try {
      if (isEdit && existing) {
        await updateTransaction(existing.id, {
          categoryId: type === 'transfer' ? null : categoryId || null,
          amountMinor,
          occurredOn,
          payee: payee.trim() || null,
          notes: notes.trim() || null,
          splits: splitting
            ? splits.map((s) => ({
                categoryId: s.categoryId,
                amountMinor: parseMinor(s.amount)!,
                notes: null,
              }))
            : [],
        });
      } else {
        await createTransaction({
          accountId,
          transferAccountId: type === 'transfer' ? transferAccountId : null,
          categoryId: type === 'transfer' ? null : categoryId || null,
          type,
          amountMinor,
          currency: account?.currency,
          occurredOn,
          payee: payee.trim() || null,
          notes: notes.trim() || null,
          splits: splitting
            ? splits.map((s) => ({
                categoryId: s.categoryId,
                amountMinor: parseMinor(s.amount)!,
                notes: null,
              }))
            : undefined,
        });
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save transaction');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    await deleteTransaction(existing.id);
    router.back();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>{isEdit ? 'Edit transaction' : 'New transaction'}</Text>
        <View style={styles.spacer} />
      </View>

      <Card style={styles.form}>
        {isEdit ? (
          <Field label="Type">
            <Muted>
              {TYPE_LABELS[existing.type]} — type and accounts can't be changed; delete and
              re-create instead.
            </Muted>
          </Field>
        ) : (
          <Field label="Type">
            <ChipRow>
              {/* Savings needs a linked goal, which the local app doesn't have yet. */}
              {(Object.keys(TYPE_LABELS) as TransactionType[])
                .filter((t) => t !== 'savings')
                .map((t) => (
                  <Chip
                    key={t}
                    label={TYPE_LABELS[t]}
                    active={type === t}
                    onPress={() => {
                      setType(t);
                      setCategoryId('');
                      setSplitting(false);
                    }}
                  />
                ))}
            </ChipRow>
          </Field>
        )}

        <Field label={type === 'transfer' ? 'From account' : 'Account'}>
          {isEdit ? (
            <Muted>{activeAccounts.find((a) => a.id === accountId)?.name ?? accountId}</Muted>
          ) : (
            <ChipRow>
              {activeAccounts.map((a) => (
                <Chip
                  key={a.id}
                  label={a.name}
                  active={accountId === a.id}
                  onPress={() => setAccountId(a.id)}
                />
              ))}
            </ChipRow>
          )}
        </Field>

        {type === 'transfer' ? (
          <Field label="To account">
            {isEdit ? (
              <Muted>
                {activeAccounts.find((a) => a.id === transferAccountId)?.name ??
                  existing?.transferAccountId}
              </Muted>
            ) : (
              <ChipRow>
                {transferTargets.map((a) => (
                  <Chip
                    key={a.id}
                    label={a.name}
                    active={transferAccountId === a.id}
                    onPress={() => setTransferAccountId(a.id)}
                  />
                ))}
              </ChipRow>
            )}
          </Field>
        ) : (
          <Field label="Category (optional)">
            <ChipRow>
              <Chip label="Uncategorized" active={!categoryId} onPress={() => setCategoryId('')} />
              {categoryOptions.map((c: Category) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  active={categoryId === c.id}
                  onPress={() => setCategoryId(c.id)}
                />
              ))}
            </ChipRow>
          </Field>
        )}

        <Field label="Amount">
          <Input
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            keyboardType="decimal-pad"
          />
        </Field>

        <Field label="Date">
          <View style={styles.dateRow}>
            <Pressable onPress={() => shiftDay(-1)} style={styles.dateBtn}>
              <Text style={styles.dateBtnText}>‹</Text>
            </Pressable>
            <Input
              value={occurredOn}
              onChangeText={setOccurredOn}
              placeholder="YYYY-MM-DD"
              style={styles.dateInput}
            />
            <Pressable onPress={() => shiftDay(1)} style={styles.dateBtn}>
              <Text style={styles.dateBtnText}>›</Text>
            </Pressable>
          </View>
        </Field>

        <Field label="Payee (optional)">
          <Input value={payee} onChangeText={setPayee} placeholder="e.g. BigBasket" />
        </Field>

        <Field label="Notes (optional)">
          <Input value={notes} onChangeText={setNotes} multiline />
        </Field>

        {type === 'expense' ? (
          <View style={styles.splitSection}>
            <View style={styles.splitHeader}>
              <Text style={styles.splitTitle}>Split across categories</Text>
              <Pressable onPress={() => setSplitting((s) => !s)}>
                <Text style={styles.splitToggle}>{splitting ? 'Off' : 'On'}</Text>
              </Pressable>
            </View>
            {splitting ? (
              <>
                {splits.map((split, index) => (
                  <View key={split.key} style={styles.splitRow}>
                    <View style={styles.splitCategory}>
                      <ChipRow>
                        {categoryOptions.map((c: Category) => (
                          <Chip
                            key={c.id}
                            label={c.name}
                            active={split.categoryId === c.id}
                            onPress={() =>
                              setSplits((prev) =>
                                prev.map((s, i) => (i === index ? { ...s, categoryId: c.id } : s)),
                              )
                            }
                          />
                        ))}
                      </ChipRow>
                    </View>
                    <View style={styles.splitAmountRow}>
                      <Input
                        value={split.amount}
                        onChangeText={(text) =>
                          setSplits((prev) =>
                            prev.map((s, i) => (i === index ? { ...s, amount: text } : s)),
                          )
                        }
                        placeholder="0.00"
                        keyboardType="decimal-pad"
                        style={styles.splitAmountInput}
                      />
                      <Pressable
                        onPress={() => setSplits((prev) => prev.filter((_, i) => i !== index))}
                        style={styles.splitRemove}
                      >
                        <Text style={styles.splitRemoveText}>✕</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
                <Button
                  label="+ Add split"
                  secondary
                  onPress={() =>
                    setSplits((prev) => [
                      ...prev,
                      { key: `s${splitKey++}`, categoryId: '', amount: '' },
                    ])
                  }
                />
                {amountMinor !== null ? (
                  <Muted>
                    Split total: {(splitSum / 100).toFixed(2)} / {(amountMinor / 100).toFixed(2)}
                  </Muted>
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}

        <FormError>{error}</FormError>
        <Button
          label={saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add transaction'}
          onPress={() => void save()}
          disabled={saving}
        />
        {isEdit ? (
          <Button
            label="Delete transaction"
            danger
            onPress={() => void remove()}
            secondary={false}
          />
        ) : null}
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
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    backgroundColor: colors.neutral[100],
  },
  dateBtnText: { fontSize: fontSizes.lg, color: colors.brand[700] },
  dateInput: { flex: 1, textAlign: 'center' },
  splitSection: { gap: spacing.sm },
  splitHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  splitTitle: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[500],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  splitToggle: { color: colors.brand[600], fontWeight: fontWeights.semibold },
  splitRow: { gap: spacing.xs },
  splitCategory: {},
  splitAmountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  splitAmountInput: { flex: 1 },
  splitRemove: { padding: spacing.sm },
  splitRemoveText: { color: colors.danger, fontSize: fontSizes.md },
});
