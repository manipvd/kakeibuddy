'use client';

import { Button } from '@kbuddy/ui-web';
import { signIn } from 'next-auth/react';
import { useState } from 'react';

export function AuthButtons({ callbackUrl = '/dashboard' }: { callbackUrl?: string }) {
  const [pending, setPending] = useState<'login' | 'register' | null>(null);

  const start = (mode: 'login' | 'register') => {
    setPending(mode);
    void signIn(
      'keycloak',
      { callbackUrl },
      mode === 'register' ? { prompt: 'create' } : undefined,
    );
  };

  return (
    <div className="flex flex-wrap gap-3">
      <Button onClick={() => start('login')} loading={pending === 'login'} disabled={!!pending}>
        Sign in
      </Button>
      <Button
        variant="secondary"
        onClick={() => start('register')}
        loading={pending === 'register'}
        disabled={!!pending}
      >
        Create an account
      </Button>
    </div>
  );
}
