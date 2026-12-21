'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Building2 } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '../../../../components/common/empty-state';
import { api, errorMessage, queryKeys } from '../../../../lib/api';

/** Every organization the user belongs to — rows link into the details page. */
export function OrganizationsSection() {
  const organizations = useQuery({
    queryKey: queryKeys.organizations,
    queryFn: () => api.organizations.list({ pageSize: 100 }),
  });

  return (
    <section className="surface-panel">
      {organizations.isPending && (
        <div className="skeleton" role="status" aria-label="Loading organizations" />
      )}
      {organizations.isError && (
        <div className="inline-error" role="alert">
          {errorMessage(organizations.error)}{' '}
          <button className="text-link" onClick={() => void organizations.refetch()}>
            Retry
          </button>
        </div>
      )}
      {organizations.data?.items.length === 0 && (
        <EmptyState
          icon={Building2}
          title="A space for your team"
          description="Create an organization to invite people and set up your first workspace."
        >
          <Link href="/organizations/new" className="portal-button">
            Create organization
          </Link>
        </EmptyState>
      )}
      <ul className="divide-y divide-slate-100">
        {organizations.data?.items.map((org) => (
          <li key={org.id}>
            <Link className="organization-row" href={`/organizations/${org.id}`}>
              <span className="mini-icon">
                <Building2 size={17} />
              </span>
              <div>
                <strong>{org.name}</strong>
                <p>
                  {org.slug} <span aria-hidden="true">·</span>{' '}
                  <span className="capitalize">{org.role}</span>
                </p>
              </div>
              <ArrowUpRight className="row-arrow" size={16} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
