'use client';

import { Alert, Button, Card, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage, queryKeys } from '../../../../lib/api';
import { formatDateTime } from '@/lib/format';

export function SessionsSection() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const sessions = useQuery({ queryKey: queryKeys.sessions, queryFn: () => api.sessions.list() });
  const revoke = useMutation({
    mutationFn: (sessionId: string) => api.sessions.revoke(sessionId),
    onSuccess: () => {
      toast('Session signed out.', { tone: 'success' });
      return queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Active sessions</h2>
      {sessions.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {sessions.isError && <Alert tone="danger">{errorMessage(sessions.error)}</Alert>}
      <ul className="divide-y divide-slate-100">
        {sessions.data?.map((session) => (
          <li key={session.id} className="flex items-center justify-between gap-4 py-2 text-sm">
            <span>
              <span className="font-medium">
                {session.ipAddress ?? 'Unknown address'}
                {session.current && ' (this device)'}
              </span>
              <span className="block text-slate-500">
                Last active {formatDateTime(session.lastAccessAt)}
              </span>
            </span>
            {!session.current && (
              <Button
                variant="ghost"
                size="sm"
                disabled={revoke.isPending}
                onClick={() => {
                  if (window.confirm('Sign out this device? Its active session will be revoked.'))
                    revoke.mutate(session.id);
                }}
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
