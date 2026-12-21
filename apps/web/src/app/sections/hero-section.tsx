import { Alert } from '@kbuddy/ui-web';
import { AuthButtons } from '../../components/auth-buttons';

export function HeroSection({ callbackUrl, error }: { callbackUrl: string; error?: string }) {
  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="text-sm font-semibold tracking-wide text-brand-600 uppercase">KakeiBuddy</p>
        <h1 className="text-4xl font-bold tracking-tight">Mindful money, together.</h1>
        <p className="text-lg text-slate-600">
          Kakeibo budgeting for you and your household — accounts, ledgers, and spending insights in
          one calm place.
        </p>
      </div>
      {error && <Alert tone="danger">We couldn’t sign you in. Please try again.</Alert>}
      <AuthButtons callbackUrl={callbackUrl} />
    </>
  );
}
