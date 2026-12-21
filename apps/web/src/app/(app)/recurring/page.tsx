import type { Metadata } from 'next';
import { RecurringSection } from './sections/recurring-section';

export const metadata: Metadata = { title: 'Recurring' };

export default function RecurringPage() {
  return <RecurringSection />;
}
