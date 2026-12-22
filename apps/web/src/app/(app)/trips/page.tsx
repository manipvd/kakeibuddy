'use client';

import type { Metadata } from 'next';
import { TripsSection } from './sections/trips-section';

export const metadata: Metadata = { title: 'Trips' };

export default function TripsPage() {
  return <TripsSection />;
}
