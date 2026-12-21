import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import { Card, Muted, SectionTitle } from '../components/ui';
import { useLocal } from '../lib/store';

export default function SettingsScreen() {
  const { accounts, categories, transactions } = useLocal();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
        <PressableBack />
      </View>

      <View style={styles.section}>
        <SectionTitle>About</SectionTitle>
        <Card>
          <Text style={styles.rowTitle}>KakeiBuddy Local</Text>
          <Muted>
            A fully on-device personal finance app. All data lives in a SQLite database on this
            device — no account, no server, no sync.
          </Muted>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Storage</SectionTitle>
        <Card>
          <View style={styles.statRow}>
            <Muted>Accounts</Muted>
            <Text style={styles.statValue}>{accounts.length}</Text>
          </View>
          <View style={styles.statRow}>
            <Muted>Categories</Muted>
            <Text style={styles.statValue}>{categories.length}</Text>
          </View>
          <View style={styles.statRow}>
            <Muted>Transactions</Muted>
            <Text style={styles.statValue}>{transactions.length}</Text>
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Privacy</SectionTitle>
        <Card>
          <Muted>
            Uninstalling the app deletes the local database. There is no cloud copy — export or back
            up your data if you need it.
          </Muted>
        </Card>
      </View>
    </ScrollView>
  );
}

function PressableBack() {
  return (
    <Text style={styles.back} onPress={() => router.back()}>
      ← Back
    </Text>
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
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  back: { color: colors.brand[600], fontWeight: fontWeights.semibold },
  section: { gap: spacing.sm },
  rowTitle: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
    color: colors.neutral[900],
    marginBottom: spacing.xs,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  statValue: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[900],
  },
});
