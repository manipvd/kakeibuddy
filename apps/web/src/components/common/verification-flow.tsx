'use client';

import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, InputField, useToast } from '@kbuddy/ui-web';
import type { VerificationChallengeInfo, VerificationType } from '@kbuddy/types';
import { api, errorMessage, queryKeys } from '../../lib/api';

type Step = { stage: 'edit' } | { stage: 'confirm'; challenge: VerificationChallengeInfo };

/**
 * Two-step OTP verification for sensitive profile changes. Step one collects the new value
 * and requests the code; step two confirms it. The change applies only after confirmation.
 */
export function VerificationFlow({
  type,
  title,
  description,
  children,
  request,
  completeLabel,
  onConfirmed,
  submitDisabled = false,
}: {
  type: VerificationType;
  title: string;
  description: string;
  /** The edit-step fields; must render inside a form context-free fragment. */
  children: (disabled: boolean) => ReactNode;
  request: () => Promise<VerificationChallengeInfo>;
  /** What the user sees when the change is done, e.g. "Email updated". */
  completeLabel: string;
  onConfirmed?: () => void;
  /** Disables the send button — e.g. while the two password fields don't match. */
  submitDisabled?: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>({ stage: 'edit' });
  const [code, setCode] = useState('');

  const send = useMutation({
    mutationFn: request,
    onSuccess: (challenge) => {
      setStep({ stage: 'confirm', challenge });
      setCode('');
      toast(
        challenge.sent
          ? `Code sent to ${challenge.destination}`
          : 'Mail is not configured — in development the code is in the service logs',
        { tone: challenge.sent ? 'success' : 'info' },
      );
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const confirm = useMutation({
    mutationFn: () => api.users.verification.confirm({ type, code: code.trim() }),
    onSuccess: () => {
      toast(completeLabel, { tone: 'success' });
      setStep({ stage: 'edit' });
      setCode('');
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      void queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      onConfirmed?.();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="page-description">{description}</p>
      </div>
      {step.stage === 'edit' ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            send.mutate();
          }}
        >
          {children(send.isPending)}
          {send.isError && <Alert tone="danger">{errorMessage(send.error)}</Alert>}
          <div>
            <Button
              type="submit"
              variant="secondary"
              loading={send.isPending}
              disabled={submitDisabled}
            >
              Send verification code
            </Button>
          </div>
        </form>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            confirm.mutate();
          }}
        >
          <p className="text-sm text-slate-600">
            Enter the 6-digit code sent to <strong>{step.challenge.destination}</strong>. It expires
            in 10 minutes.
          </p>
          <InputField
            label="Verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          {confirm.isError && <Alert tone="danger">{errorMessage(confirm.error)}</Alert>}
          <div className="flex gap-2">
            <Button
              type="submit"
              loading={confirm.isPending}
              disabled={!/^[0-9]{6}$/.test(code.trim())}
            >
              Confirm
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setStep({ stage: 'edit' });
                setCode('');
              }}
            >
              Back
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
