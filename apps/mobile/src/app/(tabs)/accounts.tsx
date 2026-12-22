import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import type { Account } from '@kbuddy/types';
import { Card, ErrorText, Muted } from '../../components/ui';
import { apiClient } from '../../lib/api';
import { formatMinor } from '../../lib/money';
import { useSession } from '../../lib/session';

const TYPE_LABELS: Record<string, string> = {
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
  business: 'Business',
  other: 'Other',
};

export default function AccountsScreen() {
  const { orgId, workspaceId } = useSession();
  const scoped = !!orgId && !!workspaceId;

  const accounts = useQuery({
    queryKey: ['accounts', orgId, workspaceId],
    queryFn: () => apiClient.finance.accounts(orgId!, workspaceId!),
    enabled: scoped,
  });

  const data = (accounts.data ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={data}
      keyExtractor={(a: Account) => a.id}
      refreshControl={
        <RefreshControl
          refreshing={accounts.isRefetching}
          onRefresh={() => void accounts.refetch()}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.title}>Accounts</Text>
          <ErrorText>{accounts.error instanceof Error ? accounts.error.message : null}</ErrorText>
        </View>
      }
      renderItem={({ item }: { item: Account }) => (
        <Card style={[styles.row, !item.isActive && styles.inactive]}>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>
              {item.name}
              {!item.isActive ? ' (archived)' : ''}
            </Text>
            <Muted>
              {TYPE_LABELS[item.type] ?? item.type}
              {item.institution ? ` · ${item.institution}` : ''}
            </Muted>
          </View>
          <View style={styles.amountWrap}>
            <Text style={[styles.amount, item.balanceMinor < 0 && styles.negative]}>
              {formatMinor(item.balanceMinor, item.currency)}
            </Text>
            {item.type === 'credit_card' && item.creditLimitMinor ? (
              <Muted>limit {formatMinor(item.creditLimitMinor, item.currency)}</Muted>
            ) : null}
          </View>
        </Card>
      )}
      ListEmptyComponent={
        accounts.isLoading ? undefined : (
          <Muted style={styles.empty}>No accounts yet — add one on the web app.</Muted>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing['3xl'] },
  header: { marginBottom: spacing.sm, gap: spacing.xs },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowMain: { flex: 1, gap: 2 },
  rowTitle: { fontSize: fontSizes.md, fontWeight: fontWeights.medium, color: colors.neutral[900] },
  amountWrap: { alignItems: 'flex-end', gap: 2 },
  amount: { fontSize: fontSizes.md, fontWeight: fontWeights.semibold, color: colors.neutral[900] },
  negative: { color: colors.danger },
  inactive: { opacity: 0.55 },
  empty: { textAlign: 'center', marginTop: spacing.xl },
});
