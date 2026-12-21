import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import { Button } from '@kbuddy/ui-mobile';
import { Card, Muted, SectionTitle } from '../components/ui';
import { apiClient } from '../lib/api';
import { useSession } from '../lib/session';

export default function SettingsScreen() {
  const { user, orgId, workspaceId, signOut, clearWorkspace } = useSession();

  const org = useQuery({
    queryKey: ['organization', orgId],
    queryFn: () => apiClient.organizations.get(orgId!),
    enabled: !!orgId,
  });
  const workspaces = useQuery({
    queryKey: ['workspaces', orgId],
    queryFn: () => apiClient.organizations.workspaces.list(orgId!),
    enabled: !!orgId,
  });
  const workspace = workspaces.data?.find((w) => w.id === workspaceId);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>‹ Back</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.backSpacer} />
      </View>

      <View style={styles.section}>
        <SectionTitle>Profile</SectionTitle>
        <Card>
          <Text style={styles.rowTitle}>{user?.displayName || '—'}</Text>
          <Muted>{user?.email}</Muted>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle>Ledger</SectionTitle>
        <Card style={styles.row}>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>{workspace?.name ?? '—'}</Text>
            <Muted>
              {org.data?.name ?? '—'}
              {workspace?.slug ? ` · ${workspace.slug}` : ''}
            </Muted>
          </View>
        </Card>
        <Pressable
          onPress={() => void clearWorkspace().then(() => router.replace('/select-workspace'))}
        >
          <Card style={styles.actionRow}>
            <Text style={styles.actionText}>Switch household / ledger</Text>
          </Card>
        </Pressable>
      </View>

      <View style={styles.section}>
        <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing['3xl'] },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { fontSize: fontSizes.md, color: colors.brand[600], fontWeight: fontWeights.semibold },
  backSpacer: { width: 40 },
  title: { fontSize: fontSizes.lg, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  section: { gap: spacing.sm },
  rowTitle: { fontSize: fontSizes.md, fontWeight: fontWeights.medium, color: colors.neutral[900] },
  row: { gap: 2 },
  rowMain: { flex: 1, gap: 2 },
  actionRow: {
    borderRadius: radii.md,
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  actionText: { color: colors.brand[600], fontWeight: fontWeights.semibold },
});
