import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import type { KakeiboPillar } from '@kbuddy/types';
import { Card, Muted, SectionTitle } from '../../components/ui';
import { formatMinor } from '../../lib/money';
import { summarizeMonthFor } from '../../lib/db';
import { useLocal } from '../../lib/store';

const PILLARS: { key: KakeiboPillar; label: string; hint: string }[] = [
  { key: 'needs', label: 'Needs', hint: ' essentials — keep these lean' },
  { key: 'wants', label: 'Wants', hint: ' lifestyle — the flexible pillar' },
  { key: 'cultural', label: 'Cultural', hint: ' gifts, festivals, growth' },
  { key: 'unexpected', label: 'Unexpected', hint: ' emergencies & repairs' },
];

function monthKey(offset: number) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

export default function BudgetScreen() {
  const { accounts, categories, transactions } = useLocal();
  const [offset, setOffset] = useState(0);
  const month = useMemo(() => monthKey(offset), [offset]);
  const summary = useMemo(
    () => summarizeMonthFor(transactions, categories, month),
    [transactions, categories, month],
  );
  const currency = accounts[0]?.currency ?? 'USD';
  const savingsMinor = summary.incomeMinor - summary.totalSpentMinor;
  const savingsRate =
    summary.incomeMinor > 0 ? Math.round((savingsMinor / summary.incomeMinor) * 100) : null;
  const isCurrent = offset === 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Kakeibo</Text>
        <Muted>Japanese household budgeting, on-device</Muted>
      </View>

      <View style={styles.monthNav}>
        <Pressable onPress={() => setOffset((o) => o - 1)} style={styles.navBtn}>
          <Text style={styles.navText}>‹ {monthLabel(monthKey(offset - 1))}</Text>
        </Pressable>
        <Text style={styles.monthText}>{monthLabel(month)}</Text>
        <Pressable
          onPress={() => setOffset((o) => Math.min(0, o + 1))}
          disabled={isCurrent}
          style={[styles.navBtn, isCurrent && styles.navDisabled]}
        >
          <Text style={styles.navText}>{monthLabel(monthKey(offset + 1))} ›</Text>
        </Pressable>
      </View>

      <Card>
        <View style={styles.summaryRow}>
          <View style={styles.summaryStat}>
            <Muted>Income</Muted>
            <Text style={styles.summaryValue}>{formatMinor(summary.incomeMinor, currency)}</Text>
          </View>
          <View style={styles.summaryStat}>
            <Muted>Spent</Muted>
            <Text style={styles.summaryValue}>
              {formatMinor(summary.totalSpentMinor, currency)}
            </Text>
          </View>
          <View style={styles.summaryStat}>
            <Muted>Savings</Muted>
            <Text style={[styles.summaryValue, savingsMinor < 0 && styles.negative]}>
              {formatMinor(savingsMinor, currency)}
              {savingsRate !== null ? `\n${savingsRate}%` : ''}
            </Text>
          </View>
        </View>
      </Card>

      <View style={styles.section}>
        <SectionTitle>Pillars</SectionTitle>
        {PILLARS.map((pillar) => {
          const spent = summary.pillars[pillar.key];
          const share =
            summary.totalSpentMinor > 0 ? Math.round((spent / summary.totalSpentMinor) * 100) : 0;
          return (
            <Card key={pillar.key} style={styles.pillarRow}>
              <View style={styles.pillarMain}>
                <Text style={styles.pillarName}>{pillar.label}</Text>
                <Muted>{pillar.hint}</Muted>
              </View>
              <View style={styles.pillarAmount}>
                <Text style={styles.pillarValue}>{formatMinor(spent, currency)}</Text>
                <Muted>{share}%</Muted>
              </View>
            </Card>
          );
        })}
        {summary.uncategorizedMinor > 0 ? (
          <Card style={styles.pillarRow}>
            <View style={styles.pillarMain}>
              <Text style={styles.pillarName}>Uncategorized</Text>
              <Muted>assign categories to see pillar totals</Muted>
            </View>
            <Text style={styles.pillarValue}>
              {formatMinor(summary.uncategorizedMinor, currency)}
            </Text>
          </Card>
        ) : null}
      </View>

      {summary.incomeMinor === 0 && summary.totalSpentMinor === 0 ? (
        <Muted style={styles.empty}>
          No activity in {monthLabel(month)} — record transactions to see your kakeibo.
        </Muted>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing['3xl'] },
  header: { gap: spacing.xs },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.md,
    backgroundColor: colors.neutral[100],
  },
  navDisabled: { opacity: 0.4 },
  navText: { fontSize: fontSizes.sm, color: colors.brand[700], fontWeight: fontWeights.medium },
  monthText: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[900],
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  summaryStat: { flex: 1, gap: 2 },
  summaryValue: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[900],
  },
  negative: { color: colors.danger },
  section: { gap: spacing.sm },
  pillarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  pillarMain: { flex: 1, gap: 2 },
  pillarName: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
    color: colors.neutral[900],
  },
  pillarAmount: { alignItems: 'flex-end', gap: 2 },
  pillarValue: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[900],
  },
  empty: { textAlign: 'center', marginTop: spacing.xl },
});
