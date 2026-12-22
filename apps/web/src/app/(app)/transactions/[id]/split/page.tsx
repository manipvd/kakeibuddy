import type { Metadata } from 'next';
import { SplitSection } from './sections/split-section';

export const metadata: Metadata = { title: 'Split bill' };

export default async function SplitPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SplitSection transactionId={id} />;
}
