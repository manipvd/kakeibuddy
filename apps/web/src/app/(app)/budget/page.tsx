import type { Metadata } from 'next';
import { BudgetSection } from './sections/budget-section';

export const metadata: Metadata = { title: 'Budget' };

export default function BudgetPage() {
  return <BudgetSection />;
}
