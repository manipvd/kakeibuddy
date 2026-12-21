import type { Metadata } from 'next';
import { WelcomeSection } from './sections/welcome-section';
import { WorkspaceOverviewSection } from './sections/workspace-overview-section';
import { MoneyOverviewSection } from './sections/money-overview-section';

export const metadata: Metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return (
    <>
      <WelcomeSection />
      <MoneyOverviewSection />
      <WorkspaceOverviewSection />
    </>
  );
}
