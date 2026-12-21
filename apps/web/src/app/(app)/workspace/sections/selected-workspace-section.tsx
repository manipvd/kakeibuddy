'use client';

import { useQuery } from '@tanstack/react-query';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';

export function SelectedWorkspaceSection() {
  const { organizationId, workspaceId } = usePortal();
  const workspaceQuery = useQuery({
    queryKey: queryKeys.workspaces(organizationId),
    queryFn: () => api.organizations.workspaces.list(organizationId),
    enabled: !!organizationId,
  });
  if (!organizationId) return null;
  return (
    <section className="surface-panel">
      <div className="section-heading">
        <h2>Selected ledger</h2>
      </div>
      {workspaceQuery.isPending ? (
        <p role="status">Loading ledger…</p>
      ) : workspaceQuery.isError ? (
        <div role="alert" className="inline-error">
          {errorMessage(workspaceQuery.error)}{' '}
          <button onClick={() => void workspaceQuery.refetch()}>Retry</button>
        </div>
      ) : (
        <p className="page-description">
          {workspaceQuery.data?.find((workspace) => workspace.id === workspaceId)?.name ??
            'Choose a ledger from the navigation.'}{' '}
          — manage members and invitations under Members.
        </p>
      )}
    </section>
  );
}
