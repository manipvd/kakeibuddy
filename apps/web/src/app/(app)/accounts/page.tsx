import type { Metadata } from 'next';
import { AccountsSection } from './sections/accounts-section';

export const metadata: Metadata = { title: 'Accounts' };

export default function AccountsPage() {
  return <AccountsSection />;
}
