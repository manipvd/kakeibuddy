import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import type { OrganizationWithRole } from '@kbuddy/types';
import { Card, ErrorText, Muted, Screen, SectionTitle } from '../components/ui';
import { apiClient } from '../lib/api';
import { useSession } from '../lib/session';

export default function SelectWorkspaceScreen() {
  const { selectWorkspace, user } = useSession();
  const [selectedOrg, setSelectedOrg] = useState<OrganizationWithRole | null>(null);

  const orgs = useQuery({
    queryKey: ['organizations'],
    queryFn: () => apiClient.organizations.list({ pageSize: 50 }),
  });

  const workspaces = useQuery({
    queryKey: ['workspaces', selectedOrg?.id],
    queryFn: () => apiClient.organizations.workspaces.list(selectedOrg!.id),
    enabled: !!selectedOrg,
  });

  const choose = async (workspaceId: string) => {
    if (!selectedOrg) return;
    await selectWorkspace(selectedOrg.id, workspaceId);
    router.replace('/');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Choose a ledger</Text>
        <Muted>
          {user ? `${user.displayName || user.email} — ` : ''}pick the household and ledger to
          manage.
        </Muted>

        {orgs.isLoading ? <ActivityIndicator style={styles.loader} /> : null}
        <ErrorText>
          {orgs.error instanceof Error ? orgs.error.message : orgs.error ? 'Failed to load' : null}
        </ErrorText>

        {!orgs.isLoading && orgs.data && orgs.data.items.length === 0 ? (
          <Card>
            <Muted>
              You are not a member of any household yet. Create one from the web app, then come back
              here.
            </Muted>
          </Card>
        ) : null}

        {orgs.data?.items.map((org) => (
          <Pressable key={org.id} onPress={() => setSelectedOrg(org)}>
            <Card style={[styles.row, selectedOrg?.id === org.id && styles.rowActive]}>
              <Text style={styles.rowTitle}>{org.name}</Text>
              <Muted>{org.slug}</Muted>
            </Card>
          </Pressable>
        ))}

        {selectedOrg ? (
          <View style={styles.section}>
            <SectionTitle>Ledgers in {selectedOrg.name}</SectionTitle>
            {workspaces.isLoading ? <ActivityIndicator /> : null}
            {workspaces.data?.map((ws) => (
              <Pressable key={ws.id} onPress={() => void choose(ws.id)}>
                <Card style={styles.row}>
                  <Text style={styles.rowTitle}>{ws.name}</Text>
                  <Muted>{ws.slug}</Muted>
                </Card>
              </Pressable>
            ))}
            {workspaces.data && workspaces.data.length === 0 ? (
              <Muted>No ledgers in this household yet.</Muted>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  loader: { marginVertical: spacing.lg },
  row: { gap: 2 },
  rowActive: { borderColor: colors.brand[500], borderWidth: 2 },
  rowTitle: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[900],
  },
  section: { marginTop: spacing.md, gap: spacing.sm },
});
