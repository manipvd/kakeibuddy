import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import type { Account, Category, Transaction } from '@kbuddy/types';
import { Card, Muted, SectionTitle } from '../../components/ui';
import { formatMinor } from '../../lib/money';
import { useLocal } from '../../lib/store';
import { summarizeMonthFor } from '../../lib/db';

function transactionLabel(txn: Transaction, categories: Map<string, Category>) {
  const category = txn.categoryId ? categories.get(txn.categoryId) : undefined;
  return txn.payee ?? txn.notes ?? category?.name ?? txn.type;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function HomeScreen() {
  const { accounts, categories, transactions, refresh } = useLocal();
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const activeAccounts = accounts.filter((a) => a.isActive);
  const netWorth = activeAccounts
    .filter((a) => a.includeInNetWorth)
    .reduce((sum, a) => sum + a.balanceMinor, 0);
  const currency = activeAccounts[0]?.currency ?? 'USD';
  const recent = transactions.slice(0, 8);
  const month = summarizeMonthFor(transactions, categories, currentMonth());
  const savingsMinor = month.incomeMinor - month.totalSpentMinor;
  const savingsRate =
    month.incomeMinor > 0 ? Math.round((savingsMinor / month.incomeMinor) * 100) : null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>KakeiBuddy</Text>
          <Muted>On-device · your data never leaves this phone</Muted>
        </View>
        <Pressable onPress={() => router.push('/settings')} style={styles.gear}>
          <Text style={styles.gearText}>⚙</Text>
        </Pressable>
      </View>

      <Card>
        <SectionTitle>Net worth</SectionTitle>
        <Text style={styles.netWorth}>{formatMinor(netWorth, currency)}</Text>
      </Card>

      {month.incomeMinor > 0 || month.totalSpentMinor > 0 ? (
        <Card>
          <SectionTitle>This month</SectionTitle>
          <View style={styles.monthRow}>
            <View style={styles.monthStat}>
              <Muted>Income</Muted>
              <Text style={styles.monthValue}>{formatMinor(month.incomeMinor, currency)}</Text>
            </View>
            <View style={styles.monthStat}>
              <Muted>Spent</Muted>
              <Text style={styles.monthValue}>{formatMinor(month.totalSpentMinor, currency)}</Text>
            </View>
            <View style={styles.monthStat}>
              <Muted>Savings</Muted>
              <Text style={[styles.monthValue, savingsMinor < 0 && styles.negative]}>
                {formatMinor(savingsMinor, currency)}
                {savingsRate !== null ? ` (${savingsRate}%)` : ''}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Accounts</SectionTitle>
        {activeAccounts.map((account: Account) => (
          <Card key={account.id} style={styles.row}>
            <View style={styles.rowMain}>
              <Text style={styles.rowTitle}>{account.name}</Text>
              <Muted>
                {account.type.replace(/_/g, ' ')}
                {account.institution ? ` · ${account.institution}` : ''}
              </Muted>
            </View>
            <Text style={[styles.amount, account.balanceMinor < 0 && styles.negative]}>
              {formatMinor(account.balanceMinor, account.currency)}
            </Text>
          </Card>
        ))}
        {accounts.length === 0 ? (
          <Muted>No accounts yet — tap + on the Accounts tab to add one.</Muted>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <SectionTitle>Recent activity</SectionTitle>
          <Pressable onPress={() => router.push('/(tabs)/activity')}>
            <Text style={styles.link}>See all</Text>
          </Pressable>
        </View>
        {recent.map((txn: Transaction) => {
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
        {transactions.length === 0 ? <Muted>No transactions yet.</Muted> : null}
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
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  monthStat: { flex: 1, gap: 2 },
  monthValue: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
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
});
