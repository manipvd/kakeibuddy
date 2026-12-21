import type { Metadata } from 'next';
import { LoansSection } from './sections/loans-section';

export const metadata: Metadata = { title: 'Loans' };

export default function LoansPage() {
  return <LoansSection />;
}
