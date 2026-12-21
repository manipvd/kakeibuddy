import { PiiService } from '@kbuddy/service-kit';
import type {
  Invitation as InvitationContract,
  Membership as MembershipContract,
  OrganizationWithRole,
  OrgRole,
  Workspace as WorkspaceContract,
} from '@kbuddy/types';
import {
  Prisma,
  type Invitation,
  type Membership,
  type Organization,
  type Workspace,
} from '../generated/prisma/client.js';

export const toOrganization = (org: Organization, role: OrgRole): OrganizationWithRole => ({
  id: org.id,
  name: org.name,
  slug: org.slug,
  role,
  logoDataUrl: org.logoDataUrl ?? null,
  country: org.country ?? null,
  smtp: {
    host: org.smtpHost ?? null,
    port: org.smtpPort ?? null,
    secure: org.smtpSecure ?? null,
    username: org.smtpUsername ?? null,
    fromEmail: org.smtpFromEmail ?? null,
    fromName: org.smtpFromName ?? null,
    hasPassword: Boolean(org.smtpPassword),
  },
  createdAt: org.createdAt.toISOString(),
  updatedAt: org.updatedAt.toISOString(),
});

export const toWorkspace = (w: Workspace): WorkspaceContract => ({
  id: w.id,
  organizationId: w.organizationId,
  name: w.name,
  slug: w.slug,
  createdAt: w.createdAt.toISOString(),
});

export const toMembership = (m: Membership, pii: PiiService): MembershipContract => ({
  id: m.id,
  organizationId: m.organizationId,
  userId: m.userId,
  email: pii.decrypt(m.email),
  displayName: pii.decrypt(m.displayName),
  role: m.role,
  createdAt: m.createdAt.toISOString(),
});

export const toInvitation = (i: Invitation, pii: PiiService): InvitationContract => ({
  id: i.id,
  organizationId: i.organizationId,
  email: pii.decrypt(i.email),
  role: i.role,
  status: i.status,
  expiresAt: i.expiresAt.toISOString(),
  createdAt: i.createdAt.toISOString(),
});

export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
