import type { Metadata } from 'next';
import { MembersModuleSection } from './sections/members-module-section';

export const metadata: Metadata = { title: 'Members' };

export default function MembersPage() {
  return <MembersModuleSection />;
}
