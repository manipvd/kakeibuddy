import type { Metadata } from 'next';
import { TransactionsSection } from './sections/transactions-section';

export const metadata: Metadata = { title: 'Transactions' };

export default function TransactionsPage() {
  return <TransactionsSection />;
}
