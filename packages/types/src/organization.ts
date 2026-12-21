import { z } from 'zod';

export const ORG_ROLES = ['owner', 'admin', 'member'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const INVITATION_STATUSES = ['pending', 'accepted', 'revoked'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export interface OrganizationSmtpSettings {
  host: string | null;
  port: number | null;
  secure: boolean | null;
  username: string | null;
  fromEmail: string | null;
  fromName: string | null;
  /** True when a password is stored. The password itself is never returned by the API. */
  hasPassword: boolean;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  logoDataUrl: string | null;
  /** ISO 3166-1 alpha-2 country code; null = unset. */
  country: string | null;
  smtp: OrganizationSmtpSettings;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationWithRole extends Organization {
  role: OrgRole;
}

export interface Workspace {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  createdAt: string;
}

/** Public-safe workspace resolution for unauthenticated booking pages. */
export interface PublicWorkspaceInfo {
  organization: { id: string; name: string; slug: string; logoDataUrl: string | null };
  workspace: { id: string; name: string; slug: string };
  staff: { userId: string; displayName: string }[];
}

export interface Membership {
  id: string;
  organizationId: string;
  userId: string;
  email: string;
  displayName: string;
  role: OrgRole;
  createdAt: string;
}

export interface Invitation {
  id: string;
  organizationId: string;
  email: string;
  role: OrgRole;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
}

export interface CreatedInvitation extends Invitation {
  token: string;
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const slug = z
  .string()
  .min(2)
  .max(48)
  .regex(SLUG_PATTERN, 'Use lowercase letters, numbers and single hyphens');

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slug.optional(),
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

const DATA_URL_PATTERN = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i;
/** Roughly 256 KB of image data — base64 inflates size by ~4/3. */
const LOGO_MAX_LENGTH = 350_000;

export const smtpSettingsSchema = z.object({
  host: z.string().trim().max(200).nullable().optional(),
  port: z.number().int().min(1).max(65535).nullable().optional(),
  secure: z.boolean().nullable().optional(),
  username: z.string().trim().max(200).nullable().optional(),
  /** Write-only — encrypted before storage, never returned. */
  password: z.string().max(200).nullable().optional(),
  fromEmail: z.string().trim().email().max(200).nullable().optional(),
  fromName: z.string().trim().max(120).nullable().optional(),
});
export type UpdateSmtpSettingsInput = z.infer<typeof smtpSettingsSchema>;

/** Platform-wide default SMTP settings — the common level organizations inherit. */
export interface PlatformSmtpSettings extends OrganizationSmtpSettings {
  updatedAt: string | null;
}

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  logoDataUrl: z
    .string()
    .max(LOGO_MAX_LENGTH, 'Logo must be smaller than ~256 KB')
    .regex(DATA_URL_PATTERN, 'Logo must be a PNG, JPEG, WebP or SVG image')
    .nullable()
    .optional(),
  /** ISO 3166-1 alpha-2; normalized to uppercase. null clears the value. */
  country: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .transform((v) => v.toUpperCase())
    .nullable()
    .optional(),
  smtp: smtpSettingsSchema.nullable().optional(),
});
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slug.optional(),
});
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;

export const updateWorkspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slug.optional(),
});
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;

export const createInvitationSchema = z.object({
  email: z.email().max(254),
  role: z.enum(['admin', 'member']),
});
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

export const updateMemberRoleSchema = z.object({
  role: z.enum(ORG_ROLES),
});
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;

export const acceptInvitationSchema = z.object({
  token: z.string().min(1),
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const ORG_PERMISSIONS = [
  'organization:read',
  'organization:update',
  'organization:delete',
  'workspace:read',
  'workspace:manage',
  'member:read',
  'member:manage',
  'invitation:manage',
] as const;
export type OrgPermission = (typeof ORG_PERMISSIONS)[number];

const MEMBER_PERMISSIONS: OrgPermission[] = ['organization:read', 'workspace:read', 'member:read'];
const ADMIN_PERMISSIONS: OrgPermission[] = [
  ...MEMBER_PERMISSIONS,
  'organization:update',
  'workspace:manage',
  'member:manage',
  'invitation:manage',
];

export const ROLE_PERMISSIONS: Record<OrgRole, readonly OrgPermission[]> = {
  member: MEMBER_PERMISSIONS,
  admin: ADMIN_PERMISSIONS,
  owner: ORG_PERMISSIONS,
};

export function hasOrgPermission(role: OrgRole, permission: OrgPermission): boolean {
  return (ROLE_PERMISSIONS[role] as readonly OrgPermission[]).includes(permission);
}

/* Org-scoped transactional mail — services send on behalf of a member via
   POST /v1/organizations/:orgId/mail; delivery resolves org SMTP over platform. */

export const sendMailSchema = z.object({
  to: z.string().trim().email().max(254),
  subject: z.string().trim().min(1).max(200),
  text: z.string().min(1).max(50_000),
  html: z.string().max(100_000).optional(),
});
export type SendMailInput = z.infer<typeof sendMailSchema>;

export interface SendMailResult {
  sent: boolean;
  reason?: 'smtp_not_configured' | 'delivery_failed' | 'service_key_not_configured';
}
