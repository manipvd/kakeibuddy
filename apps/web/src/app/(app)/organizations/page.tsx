import type { Metadata } from 'next';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { PageHeading } from '../../../components/common/page-heading';
import { OrganizationsSection } from './sections/organizations-section';

export const metadata: Metadata = { title: 'Organizations' };

export default function OrganizationsPage() {
  return (
    <>
      <PageHeading
        eyebrow="Organizations"
        title="Your organizations."
        description="Organizations are the top-level teams in KakeiBuddy — they hold members, roles and workspaces."
        action={
          <Link href="/organizations/new" className="portal-button">
            <Plus size={15} />
            Create organization
          </Link>
        }
      />
      <OrganizationsSection />
    </>
  );
}
