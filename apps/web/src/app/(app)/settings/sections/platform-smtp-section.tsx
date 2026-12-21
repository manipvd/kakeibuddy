'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Card, useToast } from '@kbuddy/ui-web';
import { api, errorMessage } from '@/lib/api';
import { SmtpSettingsForm } from '@/components/common/smtp-settings-form';

/** Platform-wide default SMTP — organizations inherit these values per-field. */
export function PlatformSmtpSection() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const smtp = useQuery({
    queryKey: ['platform', 'settings', 'smtp'],
    queryFn: () => api.platformSettings.smtp.get(),
  });

  const save = useMutation({
    mutationFn: (input: Parameters<typeof api.platformSettings.smtp.update>[0]) =>
      api.platformSettings.smtp.update(input),
    onSuccess: () => {
      toast('Platform SMTP settings saved', { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'settings', 'smtp'] });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Card className="mt-4 flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Platform email (SMTP)</h2>
      <p className="text-sm text-slate-500">
        The default outgoing mail server for every organization. Organizations can override these
        values per-field in their own settings.
      </p>
      {smtp.isPending ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : smtp.data ? (
        <SmtpSettingsForm
          key={smtp.data.updatedAt ?? 'unset'}
          value={smtp.data}
          canEdit
          saving={save.isPending}
          emptyMeansInherit={false}
          onSubmit={(input) => save.mutate(input)}
        />
      ) : (
        <Alert tone="danger">{errorMessage(smtp.error)}</Alert>
      )}
    </Card>
  );
}
