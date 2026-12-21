import type { Metadata } from 'next';
import { InsightsSection } from './sections/insights-section';

export const metadata: Metadata = { title: 'Insights' };

export default function InsightsPage() {
  return <InsightsSection />;
}
