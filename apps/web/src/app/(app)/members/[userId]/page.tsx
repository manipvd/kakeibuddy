import { MemberDetailPage } from './sections/member-detail-page';

export default async function MemberPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <MemberDetailPage userId={userId} />;
}
