'use client';

import { useState } from 'react';
import type { UserProfile } from '@kbuddy/types';
import { Card, InputField } from '@kbuddy/ui-web';
import { api } from '../../../../lib/api';
import { VerificationFlow } from '../../../../components/common/verification-flow';

/**
 * Email, phone and password changes — each gated behind an OTP sent by email.
 * Display name editing stays in the plain profile form; everything sensitive lives here.
 */
export function ContactSecuritySection({ profile }: { profile: UserProfile }) {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordRepeat, setPasswordRepeat] = useState('');
  const passwordsMatch = password.length > 0 && password === passwordRepeat;

  return (
    <Card className="flex flex-col gap-8">
      <div>
        <h2 className="text-lg font-semibold">Sign-in & contact</h2>
        <p className="page-description">
          Changing your email, phone number or password requires a verification code sent by email —
          so only you can apply them.
        </p>
      </div>

      <VerificationFlow
        type="email"
        title="Email address"
        description={`Currently ${profile.email}. The code is sent to the new address to prove you own it.`}
        completeLabel="Email updated — use it the next time you sign in"
        request={() => api.users.verification.requestEmailChange({ email: email.trim() })}
      >
        {(disabled) => (
          <InputField
            label="New email address"
            type="email"
            autoComplete="email"
            value={email}
            disabled={disabled}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </VerificationFlow>

      <div className="border-t border-slate-100" />

      <VerificationFlow
        type="phone"
        title="Phone number"
        description={
          profile.phone
            ? `Currently ${profile.phone}. The code goes to your email address.`
            : 'No phone number yet. The code goes to your email address.'
        }
        completeLabel="Phone number updated"
        request={() => api.users.verification.requestPhoneChange({ phone: phone.trim() || null })}
      >
        {(disabled) => (
          <InputField
            label="New phone number"
            type="tel"
            autoComplete="tel"
            placeholder="+1 555 010 2233"
            value={phone}
            disabled={disabled}
            onChange={(event) => setPhone(event.target.value)}
          />
        )}
      </VerificationFlow>

      <div className="border-t border-slate-100" />

      <VerificationFlow
        type="password"
        title="Password"
        description="The code goes to your email address. After the change every device is signed out — sign in again with the new password."
        completeLabel="Password updated — sign in again with your new password"
        request={() => api.users.verification.requestPasswordChange({ password })}
        submitDisabled={!passwordsMatch || password.length < 8}
      >
        {(disabled) => (
          <>
            <InputField
              label="New password"
              type="password"
              autoComplete="new-password"
              value={password}
              disabled={disabled}
              hint="At least 8 characters"
              onChange={(event) => setPassword(event.target.value)}
            />
            <InputField
              label="Repeat new password"
              type="password"
              autoComplete="new-password"
              value={passwordRepeat}
              disabled={disabled}
              error={passwordRepeat && !passwordsMatch ? 'The passwords do not match' : undefined}
              onChange={(event) => setPasswordRepeat(event.target.value)}
            />
          </>
        )}
      </VerificationFlow>
    </Card>
  );
}
