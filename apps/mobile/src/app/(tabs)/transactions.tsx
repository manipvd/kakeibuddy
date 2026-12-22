import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import type { Account, Category, Transaction, TransactionType } from '@kbuddy/types';
import { Card, ErrorText, Muted } from '../../components/ui';
import { apiClient } from '../../lib/api';
import { formatMinor } from '../../lib/money';
import { useSession } from '../../lib/session';

const FILTERS: { key: TransactionType | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'expense', label: 'Spent' },
  { key: 'income', label: 'Earned' },
  { key: 'refund', label: 'Refunds' },
  { key: 'savings', label: 'Savings' },
  { key: 'investment', label: 'Invested' },
  { key: 'transfer', label: 'Transfers' },
];

const TYPE_LABELS: Record<TransactionType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
  refund: 'Refund',
  savings: 'Savings',
  investment: 'Investment',
};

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
  return txn.payee ?? txn.notes ?? category?.name ?? TYPE_LABELS[txn.type];
}

export default function TransactionsScreen() {
  const { orgId, workspaceId } = useSession();
  const scoped = !!orgId && !!workspaceId;
  const [filter, setFilter] = useState<TransactionType | 'all'>('all');

  const transactions = useInfiniteQuery({
    queryKey: ['transactions', 'list', orgId, workspaceId, filter],
    queryFn: ({ pageParam }) =>
      apiClient.finance.transactions(orgId!, workspaceId!, {
        page: pageParam,
        pageSize: 25,
        type: filter === 'all' ? undefined : filter,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    enabled: scoped,
  });

  const accounts = useQuery({
    queryKey: ['accounts', orgId, workspaceId],
    queryFn: () => apiClient.finance.accounts(orgId!, workspaceId!),
    enabled: scoped,
  });
  const categories = useQuery({
    queryKey: ['categories', orgId, workspaceId],
    queryFn: () => apiClient.finance.categories(orgId!, workspaceId!),
    enabled: scoped,
  });

  const items = useMemo(
    () => transactions.data?.pages.flatMap((p) => p.items) ?? [],
    [transactions.data],
  );
  const accountById = new Map((accounts.data ?? []).map((a: Account) => [a.id, a]));
  const categoryById = new Map((categories.data ?? []).map((c: Category) => [c.id, c]));

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Activity</Text>
        <ErrorText>
          {transactions.error instanceof Error ? transactions.error.message : null}
        </ErrorText>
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
        onEndReached={() => {
          if (transactions.hasNextPage && !transactions.isFetchingNextPage) {
            void transactions.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={transactions.isRefetching}
            onRefresh={() => void transactions.refetch()}
          />
        }
        ListEmptyComponent={
          transactions.isLoading ? undefined : (
            <Muted style={styles.empty}>No transactions match this filter.</Muted>
          )
        }
        ListFooterComponent={
          transactions.isFetchingNextPage ? <Muted style={styles.footer}>Loading…</Muted> : undefined
        }
        renderItem={({ item }: { item: Transaction }) => {
          const account = accountById.get(item.accountId);
          const isTransfer = item.type === 'transfer';
          const positive = item.type === 'income' || item.type === 'refund';
          const isExpense = item.type === 'expense';
          const badges = [
            item.hasBillSplit ? 'split' : null,
            item.tripId ? 'trip' : null,
            item.isReviewed ? 'reviewed' : null,
            item.excludeFromStats ? 'excluded' : null,
            ...(item.labels ?? []),
          ].filter(Boolean);
          return (
            <Card style={styles.row}>
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {labelFor(item, categoryById, accountById)}
                </Text>
                <Muted>
                  {item.occurredOn}
                  {account ? ` · ${account.name}` : ''}
                  {item.origin !== 'manual' ? ` · ${item.origin}` : ''}
                  {badges.length > 0 ? ` · ${badges.join(', ')}` : ''}
                </Muted>
              </View>
              <Text
                style={[
                  styles.amount,
                  positive && styles.positive,
                  isExpense && styles.negative,
                  isTransfer && styles.mutedAmount,
                ]}
              >
                {isTransfer ? '⇄ ' : positive ? '+' : '−'}
                {formatMinor(item.amountMinor, item.currency)}
              </Text>
            </Card>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  header: { padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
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
  positive: { color: colors.success },
  mutedAmount: { color: colors.neutral[500], fontWeight: fontWeights.regular },
  empty: { textAlign: 'center', marginTop: spacing.xl },
  footer: { textAlign: 'center', paddingVertical: spacing.md },
});
