'use client';

import type { Membership, OrgRole } from '@kbuddy/types';
import { Alert, Card, SelectMenu, useToast } from '@kbuddy/ui-web';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { api, errorMessage, queryKeys } from '../../../../lib/api';
import { InfiniteScrollSentinel } from '../../../../components/common/infinite-scroll-sentinel';

const PAGE_SIZE = 25;

const ROLE_RANK: Record<OrgRole, number> = { owner: 3, admin: 2, member: 1 };

/** Mirrors `canManageRole` in `@kbuddy/auth` — owner manages anyone, others strictly outrank. */
const canManage = (actor: OrgRole, target: OrgRole) =>
  actor === 'owner' || ROLE_RANK[actor] > ROLE_RANK[target];

export function MembersSection({ orgId, actorRole }: { orgId: string; actorRole: OrgRole }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.users.me() });
  const members = useInfiniteQuery({
    queryKey: [...queryKeys.members(orgId), 'infinite'],
    queryFn: ({ pageParam }) =>
      api.organizations.members.list(orgId, { page: pageParam, pageSize: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const fetched = pages.reduce((sum, p) => sum + p.items.length, 0);
      return fetched < lastPage.total ? pages.length + 1 : undefined;
    },
  });
  const items = members.data?.pages.flatMap((p) => p.items) ?? [];
  const total = members.data?.pages[0]?.total ?? 0;

  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: OrgRole }) =>
      api.organizations.members.updateRole(orgId, userId, { role }),
    onSuccess: (member) => {
      toast(`${member.displayName} is now ${member.role}`, { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.members(orgId) });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const roleCell = (member: Membership) => {
    // Only owners can assign roles usefully — admins can only ever assign 'member'.
    const editable =
      actorRole === 'owner' && member.userId !== me.data?.id && canManage(actorRole, member.role);
    if (!editable) {
      return <span className="capitalize text-slate-600">{member.role}</span>;
    }
    return (
      <SelectMenu
        label={`Role for ${member.displayName}`}
        value={member.role}
        disabled={changeRole.isPending}
        onChange={(role) => changeRole.mutate({ userId: member.userId, role: role as OrgRole })}
        options={[
          { value: 'member', label: 'Member' },
          { value: 'admin', label: 'Admin' },
          ...(member.role === 'owner' ? [{ value: 'owner', label: 'Owner' }] : []),
        ]}
      />
    );
  };

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Members</h2>
      {members.isError && <Alert tone="danger">{errorMessage(members.error)}</Alert>}
      <ul className="divide-y divide-slate-100">
        {items.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-4 py-2 text-sm">
            <span>
              <Link
                href={`/members/${member.userId}`}
                className="font-medium hover:text-brand-700 hover:underline"
              >
                {member.displayName}
                {member.userId === me.data?.id && (
                  <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>
                )}
              </Link>
              <span className="block text-slate-500">{member.email}</span>
            </span>
            {roleCell(member)}
          </li>
        ))}
      </ul>
      <InfiniteScrollSentinel
        onLoadMore={() => members.fetchNextPage()}
        hasMore={members.hasNextPage ?? false}
        isLoading={members.isFetchingNextPage}
        itemsCount={items.length}
        endLabel={`All ${total} members loaded`}
      />
    </Card>
  );
}
