'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, queryKeys } from '@/lib/api';

export function WelcomeSection() {
  const me = useQuery({ queryKey: queryKeys.me, queryFn: () => api.users.me() });
  const { organizationId } = usePortal();
  return (
    <>
      <PageHeading
        eyebrow="Your household ledger"
        title={
          me.data
            ? `Welcome back, ${me.data.displayName.split(' ')[0]}.`
            : 'Your ledger, all in one place.'
        }
        description="Track spending, keep budgets honest, and save for what matters."
      />
      <div className="onboarding-banner">
        <span
          className="product-icon"
          style={{ '--product-accent': 'var(--action-primary)' } as CSSProperties}
        >
          <Sparkles size={21} />
        </span>
        <div>
          <h2>Your next chapter starts here</h2>
          <p>
            KakeiBuddy is built around the kakeibo method — needs, wants, cultural, and the
            unexpected. Set up your first ledger and start tracking.
          </p>
        </div>
        <Link href={organizationId ? '/workspace' : '/organizations/new'} className="text-link">
          {organizationId ? 'Open ledger' : 'Create household'}
          <ArrowRight size={15} />
        </Link>
      </div>
    </>
  );
}
