import type { Metadata } from 'next';
import { ImportSection } from './sections/import-section';

export const metadata: Metadata = { title: 'Import' };

export default function ImportPage() {
  return <ImportSection />;
}
