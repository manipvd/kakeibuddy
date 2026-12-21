'use client';

import { Button, buttonClasses, Card, useToast } from '@kbuddy/ui-web';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, errorMessage, queryKeys } from '@/lib/api';

export function AcceptInvitation({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const accept = useMutation({
    mutationFn: () => api.invitations.accept({ token }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.organizations });
      router.replace(`/members`);
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Card className="flex flex-col gap-4">
      <p className="text-slate-700">
        You are signed in as <strong>{email}</strong>.
      </p>
      <div className="flex gap-3">
        <Button onClick={() => accept.mutate()} loading={accept.isPending || accept.isSuccess}>
          Accept invitation
        </Button>
        <Link href="/dashboard" className={buttonClasses('ghost')}>
          Not now
        </Link>
      </div>
    </Card>
  );
}
