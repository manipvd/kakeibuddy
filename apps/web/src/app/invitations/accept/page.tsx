import { Alert } from '@kbuddy/ui-web';
import type { Metadata } from 'next';
import { getSession } from '@/lib/auth';
import { AcceptInvitation } from './sections/accept-invitation-section';
import { SignInSection } from './sections/sign-in-section';

export const metadata: Metadata = { title: 'Accept invitation', referrer: 'no-referrer' };

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const session = token ? await getSession() : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-2xl font-bold">Join an organization on KakeiBuddy</h1>
      {!token ? (
        <Alert tone="danger">This invitation link is incomplete.</Alert>
      ) : session ? (
        <AcceptInvitation token={token} email={session.user?.email ?? ''} />
      ) : (
        <SignInSection token={token} />
      )}
    </main>
  );
}
