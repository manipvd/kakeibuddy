import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import type { Account, Category, Transaction, TransactionType } from '@kbuddy/types';
import { Card, Muted } from '../../components/ui';
import { formatMinor } from '../../lib/money';
import { useLocal } from '../../lib/store';

const FILTERS: { key: TransactionType | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'expense', label: 'Spent' },
  { key: 'income', label: 'Earned' },
  { key: 'transfer', label: 'Transfers' },
];

function labelFor(
  txn: Transaction,
  categories: Map<string, Category>,
  accounts: Map<string, Account>,
) {
  const category = txn.categoryId ? categories.get(txn.categoryId) : undefined;
  if (txn.type === 'transfer') {
    const dest = txn.transferAccountId ? accounts.get(txn.transferAccountId) : undefined;
    return `Transfer${dest ? ` → ${dest.name}` : ''}`;
  }
  return txn.payee ?? txn.notes ?? category?.name ?? txn.type;
}

export default function ActivityScreen() {
  const { accounts, categories, transactions } = useLocal();
  const [filter, setFilter] = useState<TransactionType | 'all'>('all');

  const items = useMemo(
    () =>
      transactions
        .filter((t) => filter === 'all' || t.type === filter)
        .slice()
        .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
    [transactions, filter],
  );
  const accountById = new Map(accounts.map((a: Account) => [a.id, a]));
  const categoryById = new Map(categories.map((c: Category) => [c.id, c]));

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Activity</Text>
        <Pressable onPress={() => router.push('/transaction-form')} style={styles.add}>
          <Text style={styles.addText}>+ Add</Text>
        </Pressable>
      </View>

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={[styles.chip, filter === f.key && styles.chipActive]}
          >
            <Text style={[styles.chipText, filter === f.key && styles.chipTextActive]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={items}
        keyExtractor={(t: Transaction) => t.id}
        contentContainerStyle={styles.content}
        renderItem={({ item }: { item: Transaction }) => {
          const account = accountById.get(item.accountId);
          const isIncome = item.type === 'income';
          const isTransfer = item.type === 'transfer';
          return (
            <Pressable onPress={() => router.push(`/transaction-form?id=${item.id}`)}>
              <Card style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {labelFor(item, categoryById, accountById)}
                  </Text>
                  <Muted>
                    {item.occurredOn}
                    {account ? ` · ${account.name}` : ''}
                    {item.origin !== 'manual' ? ` · ${item.origin}` : ''}
                  </Muted>
                </View>
                <Text
                  style={[
                    styles.amount,
                    !isIncome && !isTransfer && styles.negative,
                    isTransfer && styles.mutedAmount,
                  ]}
                >
                  {isTransfer ? '⇄ ' : isIncome ? '+' : '−'}
                  {formatMinor(item.amountMinor, item.currency)}
                </Text>
              </Card>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Muted style={styles.empty}>
            {filter === 'all'
              ? 'No transactions yet — tap + Add to record one.'
              : 'No transactions match this filter.'}
          </Muted>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    paddingBottom: spacing.sm,
  },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  add: {
    backgroundColor: colors.brand[600],
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  addText: { color: colors.neutral[0], fontWeight: fontWeights.semibold },
  filters: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.neutral[100],
  },
  chipActive: { backgroundColor: colors.brand[600] },
  chipText: { fontSize: fontSizes.sm, color: colors.neutral[700] },
  chipTextActive: { color: colors.neutral[0], fontWeight: fontWeights.semibold },
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing['3xl'] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowMain: { flex: 1, gap: 2 },
  rowTitle: { fontSize: fontSizes.md, fontWeight: fontWeights.medium, color: colors.neutral[900] },
  amount: { fontSize: fontSizes.md, fontWeight: fontWeights.semibold, color: colors.neutral[900] },
  negative: { color: colors.danger },
  mutedAmount: { color: colors.neutral[500], fontWeight: fontWeights.regular },
  empty: { textAlign: 'center', marginTop: spacing.xl },
});
