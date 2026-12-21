'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  createInvitationSchema,
  type CreatedInvitation,
  type CreateInvitationInput,
} from '@kbuddy/types';
import { Alert, Button, Card, SelectField, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Form } from '../../../../components/common/forms/form';
import { FormTextField } from '../../../../components/common/forms/form-text-field';
import { api, errorMessage, queryKeys } from '../../../../lib/api';
import { formatDate } from '@/lib/format';

export function InvitationsSection({ orgId, isOwner }: { orgId: string; isOwner: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const invitations = useQuery({
    queryKey: queryKeys.invitations(orgId),
    queryFn: () => api.organizations.invitations.list(orgId),
  });
  const form = useForm<CreateInvitationInput>({
    resolver: zodResolver(createInvitationSchema),
    defaultValues: { email: '', role: 'member' },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.invitations(orgId) });
  const create = useMutation({
    mutationFn: (input: CreateInvitationInput) =>
      api.organizations.invitations.create(orgId, input),
    onSuccess: (invitation) => {
      setCreated(invitation);
      form.reset();
      toast(`Invitation created for ${invitation.email}.`, { tone: 'success' });
      return refresh();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) => api.organizations.invitations.revoke(orgId, invitationId),
    onSuccess: () => {
      toast('Invitation revoked.', { tone: 'success' });
      return refresh();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });
  const inviteLink =
    created &&
    `${window.location.origin}/invitations/accept?token=${encodeURIComponent(created.token)}`;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Invitations</h2>
      <Form
        form={form}
        className="flex flex-wrap items-end gap-3"
        onSubmit={(input) => create.mutate(input)}
      >
        <div className="min-w-56 flex-1">
          <FormTextField<CreateInvitationInput>
            label="Email address"
            type="email"
            autoComplete="off"
            name="email"
          />
        </div>
        <SelectField
          label="Role"
          value={form.watch('role')}
          onValueChange={(role) => role && form.setValue('role', role as 'member' | 'admin')}
          options={[
            { value: 'member', label: 'Member' },
            ...(isOwner ? [{ value: 'admin', label: 'Admin' }] : []),
          ]}
        />
        <Button type="submit" variant="secondary" loading={create.isPending}>
          Invite
        </Button>
      </Form>
      {created && inviteLink && (
        <Alert tone="success">
          <p>
            Invitation created for <strong>{created.email}</strong>. Send them this link — it is
            shown only once and expires in 7 days:
          </p>
          <p className="mt-2 font-mono text-xs break-all select-all">{inviteLink}</p>
        </Alert>
      )}
      {invitations.isError && <Alert tone="danger">{errorMessage(invitations.error)}</Alert>}
      {invitations.data && invitations.data.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {invitations.data.map((invitation) => (
            <li
              key={invitation.id}
              className="flex items-center justify-between gap-4 py-2 text-sm"
            >
              <span>
                <span className="font-medium">{invitation.email}</span>
                <span className="block text-slate-500 capitalize">
                  {invitation.role} · expires {formatDate(invitation.expiresAt)}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={revoke.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Revoke the invitation for ${invitation.email}? This link will no longer work.`,
                    )
                  )
                    revoke.mutate(invitation.id);
                }}
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
