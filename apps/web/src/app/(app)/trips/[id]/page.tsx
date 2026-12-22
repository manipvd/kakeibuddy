import type { Metadata } from 'next';
import { TripDetailSection } from './sections/trip-detail-section';

export const metadata: Metadata = { title: 'Trip' };

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TripDetailSection tripId={id} />;
}
