'use client';

import { useQuery } from '@tanstack/react-query';
import { Alert } from '@kbuddy/ui-web';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { InvitationsSection } from './invitations-section';
import { MembersSection } from './members-section';

/** User management for the selected organization: members, roles, access and invitations. */
export function MembersModuleSection() {
  const { organizationId } = usePortal();
  const organization = useQuery({
    queryKey: queryKeys.organization(organizationId),
    queryFn: () => api.organizations.get(organizationId),
    enabled: !!organizationId,
  });

  if (!organizationId) {
    return <p className="text-sm text-slate-500">Choose an organization to manage its members.</p>;
  }
  if (organization.isPending) return <p className="text-sm text-slate-500">Loading…</p>;
  if (organization.isError) return <Alert tone="danger">{errorMessage(organization.error)}</Alert>;

  const role = organization.data.role;
  const canManage = role !== 'member';
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Members</h1>
        <p className="text-sm text-slate-600">
          User access management for {organization.data.name} — roles decide what each person can do
          across every KakeiBuddy product.
        </p>
      </div>
      {canManage && <InvitationsSection orgId={organizationId} isOwner={role === 'owner'} />}
      <MembersSection orgId={organizationId} actorRole={role} />
    </>
  );
}
