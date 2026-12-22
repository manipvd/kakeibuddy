'use client';

import { Alert } from '@kbuddy/ui-web';
import { useQuery } from '@tanstack/react-query';
import { PageHeading } from '@/components/common/page-heading';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { usePreference } from '@/lib/use-preference';
import { AppearanceSection } from './sections/appearance-section';
import { BudgetingSection } from './sections/budgeting-section';
import { ContactSecuritySection } from './sections/contact-security-section';
import { DataSection } from './sections/data-section';
import { GeneralSection } from './sections/general-section';
import { PlatformSmtpSection } from './sections/platform-smtp-section';
import { ProfileForm } from './sections/profile-form';
import { SecuritySection } from './sections/security-section';
import { SessionsSection } from './sections/sessions-section';

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'security', label: 'Security' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'data', label: 'Data' },
  { id: 'platform', label: 'Platform' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function SettingsPage() {
  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.users.me() });
  const [storedTab, setTab] = usePreference('kbuddy:settings-tab', 'profile');
  const tab: TabId = TABS.some((t) => t.id === storedTab) ? (storedTab as TabId) : 'profile';

  return (
    <>
      <PageHeading
        eyebrow="Personal account"
        title="Your account. Your peace of mind."
        description="Update your profile and review the devices signed in to KakeiBuddy."
      />
      {me.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {me.isError && <Alert tone="danger">{errorMessage(me.error)}</Alert>}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="mb-6 flex gap-1 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'border-[var(--action-primary,#0f766e)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'profile' && (
          <div className="flex flex-col gap-4">
            {me.data && <ProfileForm profile={me.data} />}
            {me.data && <ContactSecuritySection profile={me.data} />}
          </div>
        )}
        {tab === 'security' && (
          <div className="flex flex-col gap-4">
            <SessionsSection />
            <SecuritySection />
          </div>
        )}
        {tab === 'preferences' && (
          <div className="flex flex-col gap-4">
            <AppearanceSection />
            <GeneralSection />
            <BudgetingSection />
          </div>
        )}
        {tab === 'data' && <DataSection />}
        {tab === 'platform' && <PlatformSmtpSection />}
      </div>
      <p className="mt-6 text-xs text-slate-400">KakeiBuddy web · v0.1.0</p>
    </>
  );
}
