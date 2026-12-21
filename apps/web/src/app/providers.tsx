'use client';

import { ApiError } from '@kbuddy/api-client';
import { ToastProvider, useSessionExpired } from '@kbuddy/ui-web';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { signOut } from 'next-auth/react';
import { useEffect, useState, type ReactNode } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  const sessionExpired = useSessionExpired();
  useEffect(() => {
    if (!sessionExpired) return;
    const callbackUrl = encodeURIComponent(window.location.pathname + window.location.search);
    // Sign out first: a session whose tokens no longer validate must not bounce the
    // sign-in page straight back here, or the redirect would loop.
    void signOut({ redirect: false }).finally(() => {
      window.location.assign('/?callbackUrl=' + callbackUrl);
    });
  }, [sessionExpired]);
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (failures, error) =>
              failures < 2 && !(error instanceof ApiError && error.status < 500),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  );
}
