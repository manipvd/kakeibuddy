import { OrganizationDetailPage } from './sections/organization-detail-page';

export default async function OrganizationPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  return <OrganizationDetailPage organizationId={organizationId} />;
}
