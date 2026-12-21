'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, useToast } from '@kbuddy/ui-web';
import { ArrowLeft, Check, Minus, ShieldCheck, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ORG_PERMISSIONS, ROLE_PERMISSIONS, type OrgPermission, type OrgRole } from '@kbuddy/types';
import { api, errorMessage, queryKeys } from '../../../../../lib/api';
import { formatDateTime } from '@/lib/format';

const PERMISSION_INFO: Record<OrgPermission, { label: string; description: string }> = {
  'organization:read': {
    label: 'View organization',
    description: 'See organization details, branding and settings',
  },
  'organization:update': {
    label: 'Edit organization',
    description: 'Change the profile, logo and SMTP settings',
  },
  'organization:delete': {
    label: 'Delete organization',
    description: 'Permanently delete the organization and its data',
  },
  'workspace:read': {
    label: 'View workspaces',
    description: 'See the workspaces in this organization',
  },
  'workspace:manage': {
    label: 'Manage workspaces',
    description: 'Create workspaces and change workspace settings',
  },
  'member:read': {
    label: 'View staff',
    description: 'See the staff directory and member profiles',
  },
  'member:manage': {
    label: 'Manage staff',
    description: 'Change member roles and remove staff below their own level',
  },
  'invitation:manage': {
    label: 'Manage invitations',
    description: 'Invite new staff members and revoke pending invitations',
  },
};

const ROLE_ORDER: OrgRole[] = ['member', 'admin', 'owner'];

const roleBadge: Record<OrgRole, string> = {
  owner: 'bg-amber-100 text-amber-700',
  admin: 'bg-teal-100 text-teal-800',
  member: 'bg-slate-100 text-slate-600',
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

export function MemberDetailSection({ orgId, userId }: { orgId: string; userId: string }) {
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const organization = useQuery({
    queryKey: queryKeys.organization(orgId),
    queryFn: () => api.organizations.get(orgId),
  });
  const members = useQuery({
    queryKey: queryKeys.members(orgId),
    queryFn: () => api.organizations.members.list(orgId, { pageSize: 100 }),
  });
  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.users.me() });

  const member = members.data?.items.find((item) => item.userId === userId);
  const myRole = organization.data?.role;
  const isSelf = me.data?.id === userId;
  // Only owners can meaningfully change roles — admins have no assignable target role.
  const canChangeRole = myRole === 'owner' && !isSelf;
  const canRemove =
    !isSelf && (myRole === 'owner' || (myRole === 'admin' && member?.role === 'member'));

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: queryKeys.members(orgId) });

  const changeRole = useMutation({
    mutationFn: (role: OrgRole) => api.organizations.members.updateRole(orgId, userId, { role }),
    onSuccess: (updated) => {
      toast(`${updated.displayName} is now ${updated.role}`, { tone: 'success' });
      invalidate();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const remove = useMutation({
    mutationFn: () => api.organizations.members.remove(orgId, userId),
    onSuccess: () => {
      toast('Member removed', { tone: 'success' });
      invalidate();
      router.push('/members');
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (organization.isPending || members.isPending)
    return <p className="text-sm text-slate-500">Loading…</p>;
  if (organization.isError) return <Alert tone="danger">{errorMessage(organization.error)}</Alert>;
  if (!member) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-slate-500">This person is not a member of the organization.</p>
        <Link
          href="/members"
          className="inline-flex items-center gap-1 text-sm text-brand-700 underline"
        >
          <ArrowLeft size={14} /> Back to members
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/members"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft size={15} /> Back to members
      </Link>

      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-100 text-lg font-bold text-brand-700"
          >
            {initials(member.displayName)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold">
              {member.displayName}
              {isSelf && <span className="ml-2 text-sm font-normal text-slate-400">(you)</span>}
            </h1>
            <p className="text-sm text-slate-500">{member.email}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              Joined {formatDateTime(member.createdAt)}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-sm font-semibold capitalize ${roleBadge[member.role]}`}
          >
            {member.role}
          </span>
        </div>

        {canChangeRole && (
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <span className="text-sm font-medium text-slate-700">Change role</span>
            <div className="flex gap-2">
              {ROLE_ORDER.map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={changeRole.isPending || role === member.role}
                  onClick={() => changeRole.mutate(role)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold capitalize transition disabled:cursor-default ${
                    role === member.role
                      ? 'border-teal-600 bg-teal-700 text-white'
                      : 'border-slate-200 text-slate-600 hover:border-teal-400'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
            {member.role === 'owner' && (
              <span className="text-xs text-slate-400">
                Demoting an owner requires another owner to remain.
              </span>
            )}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck size={16} className="text-brand-600" /> Permissions
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          What each role can do in this organization. {member.displayName}&rsquo;s current role is
          highlighted.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-400">
                <th className="py-2 pr-4 font-semibold">Permission</th>
                {ROLE_ORDER.map((role) => (
                  <th
                    key={role}
                    className={`px-3 py-2 text-center font-semibold capitalize ${
                      role === member.role ? 'bg-teal-50/70 text-teal-800' : ''
                    }`}
                  >
                    {role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ORG_PERMISSIONS.map((permission) => (
                <tr key={permission}>
                  <td className="py-2.5 pr-4">
                    <div className="font-medium">{PERMISSION_INFO[permission].label}</div>
                    <div className="text-xs text-slate-400">
                      {PERMISSION_INFO[permission].description}
                    </div>
                  </td>
                  {ROLE_ORDER.map((role) => {
                    const allowed = ROLE_PERMISSIONS[role].includes(permission);
                    return (
                      <td
                        key={role}
                        className={`px-3 py-2.5 text-center ${role === member.role ? 'bg-teal-50/70' : ''}`}
                      >
                        {allowed ? (
                          <Check
                            size={16}
                            className="inline text-emerald-600"
                            aria-label="Allowed"
                          />
                        ) : (
                          <Minus
                            size={16}
                            className="inline text-slate-300"
                            aria-label="Not allowed"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Permissions are enforced by the API — changing a role takes effect immediately.
        </p>
      </Card>

      {canRemove && (
        <Card>
          <h2 className="text-lg font-semibold text-rose-700">Danger zone</h2>
          <p className="mt-1 text-sm text-slate-500">
            Removing {member.displayName} ends their access immediately. Their ledger entries are
            kept for the record.
          </p>
          <div className="mt-3">
            {confirmingRemove ? (
              <div className="flex items-center gap-2">
                <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
                  Confirm removal
                </Button>
                <Button variant="secondary" onClick={() => setConfirmingRemove(false)}>
                  Keep member
                </Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmingRemove(true)}>
                <Trash2 size={14} className="mr-1.5 inline" /> Remove from organization
              </Button>
            )}
          </div>
        </Card>
      )}
      {remove.error && <Alert tone="danger">{errorMessage(remove.error)}</Alert>}
    </div>
  );
}
