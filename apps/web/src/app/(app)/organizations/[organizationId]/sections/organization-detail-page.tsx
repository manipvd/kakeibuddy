'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createWorkspaceSchema, type CreateWorkspaceInput, type Workspace } from '@kbuddy/types';
import { Alert, Button, InputField, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PageHeading } from '../../../../../components/common/page-heading';
import { Form } from '../../../../../components/common/forms/form';
import { FormTextField } from '../../../../../components/common/forms/form-text-field';
import { api, errorMessage, queryKeys } from '../../../../../lib/api';

/**
 * Organization details: identity info plus full workspace management. Product data is
 * workspace-scoped, so deletion is confirmed explicitly and the risk is spelled out.
 */
export function OrganizationDetailPage({ organizationId }: { organizationId: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const organization = useQuery({
    queryKey: queryKeys.organization(organizationId),
    queryFn: () => api.organizations.get(organizationId),
  });
  const workspaces = useQuery({
    queryKey: queryKeys.workspaces(organizationId),
    queryFn: () => api.organizations.workspaces.list(organizationId),
  });
  const canManage = organization.data?.role === 'owner' || organization.data?.role === 'admin';
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.workspaces(organizationId) });

  const createForm = useForm<CreateWorkspaceInput>({
    resolver: zodResolver(createWorkspaceSchema),
    defaultValues: { name: '' },
  });
  const create = useMutation({
    mutationFn: (input: CreateWorkspaceInput) =>
      api.organizations.workspaces.create(organizationId, input),
    onSuccess: () => {
      createForm.reset();
      toast('Workspace created', { tone: 'success' });
      return invalidate();
    },
  });
  const rename = useMutation({
    mutationFn: ({ workspaceId, name }: { workspaceId: string; name: string }) =>
      api.organizations.workspaces.update(organizationId, workspaceId, { name }),
    onSuccess: () => {
      setEditingId(null);
      toast('Workspace renamed', { tone: 'success' });
      return invalidate();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });
  const remove = useMutation({
    mutationFn: (workspaceId: string) =>
      api.organizations.workspaces.delete(organizationId, workspaceId),
    onSuccess: () => {
      toast('Workspace deleted', { tone: 'success' });
      return invalidate();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (organization.isPending) {
    return <div className="skeleton" role="status" aria-label="Loading organization" />;
  }
  if (organization.isError) {
    return <Alert tone="danger">{errorMessage(organization.error)}</Alert>;
  }
  const org = organization.data;

  const startRename = (workspace: Workspace) => {
    setEditingId(workspace.id);
    setEditName(workspace.name);
  };
  const confirmDelete = (workspace: Workspace) => {
    const warning =
      `Delete workspace "${workspace.name}"?\n\n` +
      'Records in every product that belong to this workspace become unreachable. ' +
      'This cannot be undone.';
    if (window.confirm(warning)) remove.mutate(workspace.id);
  };

  return (
    <>
      <PageHeading
        eyebrow="Organization"
        title={`${org.name}.`}
        description={`${org.slug} — you are ${org.role === 'owner' ? 'the owner' : `an ${org.role}`} here.`}
      />

      <section className="surface-panel flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Workspaces</h2>
          {workspaces.data && (
            <span className="text-sm text-slate-500">{workspaces.data.length} total</span>
          )}
        </div>
        {workspaces.isError && <Alert tone="danger">{errorMessage(workspaces.error)}</Alert>}
        <ul className="divide-y divide-slate-100">
          {workspaces.data?.map((workspace) => (
            <li key={workspace.id} className="flex items-center gap-3 py-3">
              <span className="mini-icon">
                <Boxes size={16} />
              </span>
              {editingId === workspace.id ? (
                <form
                  className="flex flex-1 items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (editName.trim().length >= 2) {
                      rename.mutate({ workspaceId: workspace.id, name: editName.trim() });
                    }
                  }}
                >
                  <div className="flex-1">
                    <InputField
                      label="Workspace name"
                      value={editName}
                      autoFocus
                      onChange={(event) => setEditName(event.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="secondary" loading={rename.isPending}>
                    Save
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <div className="flex-1">
                    <strong className="text-sm">{workspace.name}</strong>
                    <p className="text-xs text-slate-500">{workspace.slug}</p>
                  </div>
                  {canManage && (
                    <div className="flex gap-1">
                      <button
                        className="icon-button"
                        aria-label={`Rename ${workspace.name}`}
                        onClick={() => startRename(workspace)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Delete ${workspace.name}`}
                        disabled={remove.isPending}
                        onClick={() => confirmDelete(workspace)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
          {workspaces.data?.length === 0 && (
            <li className="py-4 text-sm text-slate-500">
              No workspaces yet — create the first one below.
            </li>
          )}
        </ul>

        {canManage ? (
          <Form
            form={createForm}
            className="flex items-end gap-3"
            onSubmit={(input) => create.mutate(input)}
          >
            <div className="flex-1">
              <FormTextField<CreateWorkspaceInput>
                label="New workspace name"
                name="name"
                error={create.isError ? errorMessage(create.error) : undefined}
              />
            </div>
            <Button type="submit" variant="secondary" loading={create.isPending}>
              Create workspace
            </Button>
          </Form>
        ) : (
          <p className="text-sm text-slate-500">
            Only owners and admins can create, rename or delete workspaces.
          </p>
        )}
      </section>
    </>
  );
}
