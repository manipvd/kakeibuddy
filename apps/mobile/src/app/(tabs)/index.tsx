import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import type { Account, Category, Transaction, WorkspaceInsights } from '@kbuddy/types';
import { Card, ErrorText, Muted, SectionTitle } from '../../components/ui';
import { apiClient } from '../../lib/api';
import { formatMinor } from '../../lib/money';
import { useSession } from '../../lib/session';

function transactionLabel(txn: Transaction, categories: Map<string, Category>) {
  const category = txn.categoryId ? categories.get(txn.categoryId) : undefined;
  return txn.payee ?? txn.notes ?? category?.name ?? txn.type;
}

export default function HomeScreen() {
  const { orgId, workspaceId, user } = useSession();
  const scoped = !!orgId && !!workspaceId;

  const balances = useQuery({
    queryKey: ['balances', orgId, workspaceId],
    queryFn: () => apiClient.finance.balances(orgId!, workspaceId!),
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
  const recent = useQuery({
    queryKey: ['transactions', 'recent', orgId, workspaceId],
    queryFn: () => apiClient.finance.transactions(orgId!, workspaceId!, { page: 1, pageSize: 8 }),
    enabled: scoped,
  });
  const insights = useQuery<WorkspaceInsights>({
    queryKey: ['insights', orgId, workspaceId],
    queryFn: () => apiClient.budget.insights(orgId!, workspaceId!),
    enabled: scoped,
  });

  const accountById = new Map((accounts.data ?? []).map((a: Account) => [a.id, a]));
  const balanceByAccount = new Map(
    (balances.data?.accounts ?? []).map((b) => [b.accountId, b.balanceMinor]),
  );
  const categoryById = new Map((categories.data ?? []).map((c: Category) => [c.id, c]));

  const refresh = () =>
    Promise.all([balances.refetch(), accounts.refetch(), categories.refetch(), recent.refetch()]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={recent.isRefetching} onRefresh={() => void refresh()} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>
            {user?.displayName ? `Hi, ${user.displayName}` : 'KakeiBuddy'}
          </Text>
          <Muted>Your money at a glance</Muted>
        </View>
        <Pressable onPress={() => router.push('/settings')} style={styles.gear}>
          <Text style={styles.gearText}>⚙</Text>
        </Pressable>
      </View>

      <ErrorText>
        {balances.error instanceof Error
          ? balances.error.message
          : recent.error instanceof Error
            ? recent.error.message
            : null}
      </ErrorText>

      <Card>
        <SectionTitle>Net worth</SectionTitle>
        <Text style={styles.netWorth}>
          {balances.data ? formatMinor(balances.data.netWorthMinor, balances.data.currency) : '—'}
        </Text>
      </Card>

      <View style={styles.section}>
        <SectionTitle>Accounts</SectionTitle>
        {(accounts.data ?? []).map((account: Account) => (
          <Card key={account.id} style={styles.row}>
            <View style={styles.rowMain}>
              <Text style={styles.rowTitle}>{account.name}</Text>
              <Muted>
                {account.type.replace(/_/g, ' ')}
                {account.institution ? ` · ${account.institution}` : ''}
              </Muted>
            </View>
            <Text
              style={[
                styles.amount,
                (balanceByAccount.get(account.id) ?? account.balanceMinor) < 0 && styles.negative,
              ]}
            >
              {formatMinor(
                balanceByAccount.get(account.id) ?? account.balanceMinor,
                account.currency,
              )}
            </Text>
          </Card>
        ))}
        {accounts.data && accounts.data.length === 0 ? (
          <Muted>No accounts yet — add one on the web app.</Muted>
        ) : null}
      </View>

      {insights.data && insights.data.items.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Insights</SectionTitle>
          {insights.data.items.slice(0, 3).map((item, i) => (
            <Card key={`${item.kind}-${i}`} style={styles.insightRow}>
              <View
                style={[
                  styles.insightDot,
                  item.severity === 'critical' && styles.dotCritical,
                  item.severity === 'warning' && styles.dotWarning,
                ]}
              />
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Muted>{item.detail}</Muted>
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <SectionTitle>Recent activity</SectionTitle>
          <Pressable onPress={() => router.push('/(tabs)/transactions')}>
            <Text style={styles.link}>See all</Text>
          </Pressable>
        </View>
        {(recent.data?.items ?? []).map((txn: Transaction) => {
          const account = accountById.get(txn.accountId);
          const signed =
            txn.type === 'expense' ? -txn.amountMinor : txn.type === 'income' ? txn.amountMinor : 0;
          return (
            <Card key={txn.id} style={styles.row}>
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {transactionLabel(txn, categoryById)}
                </Text>
                <Muted>
                  {txn.occurredOn}
                  {account ? ` · ${account.name}` : ''}
                </Muted>
              </View>
              <Text
                style={[
                  styles.amount,
                  signed < 0 && styles.negative,
                  txn.type === 'transfer' && styles.mutedAmount,
                ]}
              >
                {txn.type === 'transfer' ? '⇄ ' : signed < 0 ? '−' : '+'}
                {formatMinor(txn.amountMinor, txn.currency)}
              </Text>
            </Card>
          );
        })}
        {recent.data && recent.data.items.length === 0 ? <Muted>No transactions yet.</Muted> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing['3xl'] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greeting: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  gear: { padding: spacing.sm },
  gearText: { fontSize: fontSizes.xl, color: colors.neutral[600] },
  netWorth: {
    fontSize: fontSizes['2xl'],
    fontWeight: fontWeights.bold,
    color: colors.neutral[900],
  },
  section: { gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  link: { color: colors.brand[600], fontWeight: fontWeights.semibold },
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
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  insightDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
    backgroundColor: colors.brand[500],
  },
  dotCritical: { backgroundColor: colors.danger },
  dotWarning: { backgroundColor: colors.warning },
});
