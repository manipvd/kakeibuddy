import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { PortalShell } from '@/components/portal-shell';
import { getSession } from '@/lib/auth';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/');

  return (
    <PortalShell
      name={session.user?.name ?? 'Your account'}
      account={session.user?.email ?? 'account'}
    >
      {children}
    </PortalShell>
  );
}
