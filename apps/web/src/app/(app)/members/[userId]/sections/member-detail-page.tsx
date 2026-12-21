'use client';

import { usePortal } from '@/components/portal-shell';
import { MemberDetailSection } from './member-detail-section';

/** Member detail for the shell's selected organization. */
export function MemberDetailPage({ userId }: { userId: string }) {
  const { organizationId } = usePortal();
  if (!organizationId) {
    return <p className="text-sm text-slate-500">Choose an organization first.</p>;
  }
  return <MemberDetailSection orgId={organizationId} userId={userId} />;
}
