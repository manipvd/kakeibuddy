import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import type { Account } from '@kbuddy/types';
import { Card, Muted } from '../../components/ui';
import { formatMinor } from '../../lib/money';
import { useLocal } from '../../lib/store';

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
  const { accounts } = useLocal();
  const data = accounts.slice().sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Accounts</Text>
        <Pressable onPress={() => router.push('/account-form')} style={styles.add}>
          <Text style={styles.addText}>+ Add</Text>
        </Pressable>
      </View>

      <FlatList
        data={data}
        keyExtractor={(a: Account) => a.id}
        contentContainerStyle={styles.content}
        renderItem={({ item }: { item: Account }) => (
          <Pressable onPress={() => router.push(`/account-form?id=${item.id}`)}>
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
          </Pressable>
        )}
        ListEmptyComponent={
          <Muted style={styles.empty}>No accounts yet — tap + Add to create your first one.</Muted>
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
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing['3xl'] },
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
