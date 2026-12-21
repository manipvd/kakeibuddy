import { Plus } from 'lucide-react';
import Link from 'next/link';
import { OrganizationList } from '@/components/common/organization-list';

export function WorkspaceOverviewSection() {
  return (
    <div className="dashboard-columns">
      <section className="surface-panel" aria-labelledby="organizations-heading">
        <div className="section-heading">
          <h2 id="organizations-heading">Your households</h2>
          <Link href="/organizations/new" className="text-link">
            <Plus size={14} />
            Create new
          </Link>
        </div>
        <OrganizationList />
      </section>
    </div>
  );
}
