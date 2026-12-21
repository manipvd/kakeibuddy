'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Building2, Plus } from 'lucide-react';
import Link from 'next/link';
import { api, errorMessage, queryKeys } from '../../lib/api';
import { EmptyState } from './empty-state';

export function OrganizationList() {
  const organizations = useQuery({
    queryKey: queryKeys.organizations,
    queryFn: () => api.organizations.list({ pageSize: 100 }),
  });
  return (
    <>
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
            <Plus size={15} />
            Create organization
          </Link>
        </EmptyState>
      )}
      {organizations.data?.items.map((org) => (
        <Link className="organization-row" href="/members" key={org.id}>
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
          <ArrowUpRight size={15} />
        </Link>
      ))}
    </>
  );
}
