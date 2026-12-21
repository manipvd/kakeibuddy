import { Card } from '@kbuddy/ui-web';
import { AuthButtons } from '../../../../components/auth-buttons';

export function SignInSection({ token }: { token: string }) {
  return (
    <Card className="flex flex-col gap-4">
      <p className="text-slate-700">
        Sign in or create an account with the email address the invitation was sent to.
      </p>
      <AuthButtons callbackUrl={`/invitations/accept?token=${encodeURIComponent(token)}`} />
    </Card>
  );
}
