import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import type { Account, CaptureJob, CaptureJobKind } from '@kbuddy/types';
import { Button } from '@kbuddy/ui-mobile';
import { Card, ErrorText, Muted, SectionTitle } from '../../components/ui';
import { apiClient } from '../../lib/api';
import { formatMinor } from '../../lib/money';
import { useSession } from '../../lib/session';

const KIND_OPTIONS: { key: CaptureJobKind; label: string }[] = [
  { key: 'sms', label: 'SMS' },
  { key: 'receipt_text', label: 'Receipt text' },
];

export default function ImportScreen() {
  const { orgId, workspaceId } = useSession();
  const scoped = !!orgId && !!workspaceId;
  const queryClient = useQueryClient();

  const [text, setText] = useState('');
  const [kind, setKind] = useState<CaptureJobKind>('sms');
  const [job, setJob] = useState<CaptureJob | null>(null);
  const [included, setIncluded] = useState<Set<number>>(new Set());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const accounts = useQuery({
    queryKey: ['accounts', orgId, workspaceId],
    queryFn: () => apiClient.finance.accounts(orgId!, workspaceId!),
    enabled: scoped,
  });
  const jobs = useQuery({
    queryKey: ['capture-jobs', orgId, workspaceId],
    queryFn: () => apiClient.capture.jobs(orgId!, workspaceId!),
    enabled: scoped,
  });

  const activeAccounts = useMemo(
    () => (accounts.data ?? []).filter((a: Account) => a.isActive),
    [accounts.data],
  );
  const effectiveAccountId = accountId ?? activeAccounts[0]?.id ?? null;

  const parse = useMutation({
    mutationFn: () =>
      apiClient.capture.createJob(orgId!, workspaceId!, { kind, text: text.trim() }),
    onSuccess: (created) => {
      setJob(created);
      setIncluded(new Set(created.drafts.map((_, i) => i)));
      setDone(null);
    },
  });

  const confirm = useMutation({
    mutationFn: () =>
      apiClient.capture.confirmJob(orgId!, workspaceId!, job!.id, {
        entries: [...included].map((draftIndex) => ({
          draftIndex,
          accountId: effectiveAccountId!,
        })),
      }),
    onSuccess: (result) => {
      setDone(`Posted ${result.transactionIds.length} transaction(s) to your ledger.`);
      setJob(null);
      setText('');
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['accounts'] });
      void queryClient.invalidateQueries({ queryKey: ['balances'] });
      void queryClient.invalidateQueries({ queryKey: ['capture-jobs'] });
    },
  });

  const toggleDraft = (index: number) => {
    setIncluded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Import</Text>
      <Muted>Paste an SMS or receipt message — KakeiBuddy parses it into draft transactions.</Muted>

      <View style={styles.kinds}>
        {KIND_OPTIONS.map((k) => (
          <Pressable
            key={k.key}
            onPress={() => setKind(k.key)}
            style={[styles.chip, kind === k.key && styles.chipActive]}
          >
            <Text style={[styles.chipText, kind === k.key && styles.chipTextActive]}>
              {k.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        style={styles.input}
        multiline
        placeholder={
          kind === 'sms'
            ? 'e.g. Rs 450 debited from A/c XX1234 on 21-Dec-26. Avl Bal Rs 12,340.00'
            : 'Paste receipt text here…'
        }
        placeholderTextColor={colors.neutral[400]}
        value={text}
        onChangeText={setText}
        textAlignVertical="top"
      />

      <Button
        title={parse.isPending ? 'Parsing…' : 'Parse transactions'}
        loading={parse.isPending}
        disabled={!text.trim()}
        onPress={() => parse.mutate()}
      />
      <ErrorText>{parse.error instanceof Error ? parse.error.message : null}</ErrorText>
      {done ? <Text style={styles.success}>{done}</Text> : null}

      {job ? (
        <View style={styles.section}>
          <SectionTitle>
            Review {job.drafts.length} draft{job.drafts.length === 1 ? '' : 's'}
          </SectionTitle>
          <Muted>Choose the account these will post to:</Muted>
          <View style={styles.kinds}>
            {activeAccounts.map((a: Account) => (
              <Pressable
                key={a.id}
                onPress={() => setAccountId(a.id)}
                style={[styles.chip, effectiveAccountId === a.id && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, effectiveAccountId === a.id && styles.chipTextActive]}
                >
                  {a.name}
                </Text>
              </Pressable>
            ))}
          </View>
          {job.drafts.map((draft, i) => {
            const on = included.has(i);
            return (
              <Pressable key={i} onPress={() => toggleDraft(i)}>
                <Card style={[styles.draft, !on && styles.draftOff]}>
                  <View style={styles.draftCheck}>
                    <Text style={styles.check}>{on ? '☑' : '☐'}</Text>
                  </View>
                  <View style={styles.draftMain}>
                    <Text style={styles.draftAmount}>
                      {draft.type === 'income' ? '+' : '−'}
                      {formatMinor(draft.amountMinor, draft.currency ?? 'USD')}
                    </Text>
                    <Muted>
                      {draft.occurredOn}
                      {draft.payee ? ` · ${draft.payee}` : ''}
                    </Muted>
                    {draft.notes ? <Muted>{draft.notes}</Muted> : null}
                  </View>
                </Card>
              </Pressable>
            );
          })}
          <Button
            title={
              confirm.isPending
                ? 'Posting…'
                : `Post ${included.size} transaction${included.size === 1 ? '' : 's'}`
            }
            loading={confirm.isPending}
            disabled={included.size === 0 || !effectiveAccountId}
            onPress={() => confirm.mutate()}
          />
          <ErrorText>{confirm.error instanceof Error ? confirm.error.message : null}</ErrorText>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Recent imports</SectionTitle>
        {jobs.isLoading ? <ActivityIndicator /> : null}
        {(jobs.data ?? []).slice(0, 10).map((j) => (
          <Card key={j.id} style={styles.jobRow}>
            <View style={styles.jobMain}>
              <Text style={styles.jobTitle}>
                {j.kind.replace(/_/g, ' ')} · {j.drafts.length} draft
                {j.drafts.length === 1 ? '' : 's'}
              </Text>
              <Muted>
                {new Date(j.createdAt).toLocaleString()} · {j.status}
              </Muted>
            </View>
          </Card>
        ))}
        {jobs.data && jobs.data.length === 0 ? <Muted>No imports yet.</Muted> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing['3xl'] },
  title: { fontSize: fontSizes.xl, fontWeight: fontWeights.bold, color: colors.neutral[900] },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.neutral[100],
  },
  chipActive: { backgroundColor: colors.brand[600] },
  chipText: { fontSize: fontSizes.sm, color: colors.neutral[700] },
  chipTextActive: { color: colors.neutral[0], fontWeight: fontWeights.semibold },
  input: {
    minHeight: 140,
    backgroundColor: colors.neutral[0],
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    padding: spacing.md,
    fontSize: fontSizes.md,
    color: colors.neutral[900],
  },
  section: { gap: spacing.sm },
  draft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  draftOff: { opacity: 0.5 },
  draftCheck: { width: 24 },
  check: { fontSize: fontSizes.lg, color: colors.brand[600] },
  draftMain: { flex: 1, gap: 2 },
  draftAmount: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    color: colors.neutral[900],
  },
  success: { color: colors.success, fontWeight: fontWeights.medium },
  jobRow: { flexDirection: 'row', alignItems: 'center' },
  jobMain: { flex: 1, gap: 2 },
  jobTitle: { fontSize: fontSizes.md, fontWeight: fontWeights.medium, color: colors.neutral[900] },
});
