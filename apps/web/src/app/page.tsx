import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { safeCallbackUrl } from '@/lib/navigation';
import { HeroSection } from './sections/hero-section';
import { ProductPreviewSection } from './sections/product-preview-section';

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const { callbackUrl, error } = await searchParams;
  const destination = safeCallbackUrl(callbackUrl);
  if (await getSession()) redirect(destination);
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16">
      <HeroSection callbackUrl={destination} error={error} />
      <ProductPreviewSection />
    </main>
  );
}
