import Link from 'next/link';
import { PageHeading } from '../../../components/common/page-heading';
import { SelectedWorkspaceSection } from './sections/selected-workspace-section';

export default function WorkspacePage() {
  return (
    <>
      <PageHeading
        eyebrow="Ledger"
        title="Where are you working?"
        description="Choose the ledger your finances apply to. Creating, renaming and deleting ledgers happens in the household details."
        action={
          <Link href="/organizations" className="portal-button secondary">
            Manage households
          </Link>
        }
      />
      <SelectedWorkspaceSection />
    </>
  );
}
