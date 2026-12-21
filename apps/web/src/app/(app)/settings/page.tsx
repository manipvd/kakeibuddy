'use client';

import { Alert } from '@kbuddy/ui-web';
import { useQuery } from '@tanstack/react-query';
import { PageHeading } from '@/components/common/page-heading';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { AppearanceSection } from './sections/appearance-section';
import { BudgetingSection } from './sections/budgeting-section';
import { ContactSecuritySection } from './sections/contact-security-section';
import { DataSection } from './sections/data-section';
import { GeneralSection } from './sections/general-section';
import { PlatformSmtpSection } from './sections/platform-smtp-section';
import { ProfileForm } from './sections/profile-form';
import { SecuritySection } from './sections/security-section';
import { SessionsSection } from './sections/sessions-section';

export default function SettingsPage() {
  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.users.me() });
  return (
    <>
      <PageHeading
        eyebrow="Personal account"
        title="Your account. Your peace of mind."
        description="Update your profile and review the devices signed in to KakeiBuddy."
      />
      {me.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {me.isError && <Alert tone="danger">{errorMessage(me.error)}</Alert>}
      {me.data && <ProfileForm profile={me.data} />}
      {me.data && <ContactSecuritySection profile={me.data} />}
      <SessionsSection />
      <SecuritySection />
      <AppearanceSection />
      <GeneralSection />
      <BudgetingSection />
      <DataSection />
      <PlatformSmtpSection />
      <p className="text-xs text-slate-400">KakeiBuddy web · v0.1.0</p>
    </>
  );
}
