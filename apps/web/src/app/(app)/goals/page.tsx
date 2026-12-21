import type { Metadata } from 'next';
import { GoalsSection } from './sections/goals-section';

export const metadata: Metadata = { title: 'Goals' };

export default function GoalsPage() {
  return <GoalsSection />;
}
