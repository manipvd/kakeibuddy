import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { AuthUser } from '@kbuddy/auth';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import type {
  SendMailInput,
  SendMailResult,
  CreateOrganizationInput,
  CreateWorkspaceInput,
  OrganizationWithRole,
  PageQuery,
  Paginated,
  PublicWorkspaceInfo,
  UpdateOrganizationInput,
  UpdateWorkspaceInput,
  Workspace,
} from '@kbuddy/types';
import { AppError, ERROR_CODES, pageParams, paginated, slugify } from '@kbuddy/utilities';
import { PrismaService } from '../prisma.service.js';
import { AccessService } from './access.service.js';
import { isUniqueViolation, toOrganization, toWorkspace } from './mappers.js';
import { SecretsService } from './secrets.service.js';
import { MailService } from './mail.service.js';

const DERIVED_SLUG_ATTEMPTS = 5;
const DEFAULT_WORKSPACE = { name: 'General', slug: 'general' };

function deriveSlug(name: string): string {
  const slug = slugify(name);
  if (slug.length < 2) {
    throw AppError.badRequest(
      ERROR_CODES.SLUG_REQUIRED,
      'A slug could not be derived from this name; provide one explicitly',
    );
  }
  return slug;
}

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly events: EventPublisher,
    private readonly secrets: SecretsService,
    private readonly pii: PiiService,
    private readonly mail: MailService,
  ) {}

  /**
   * Unauthenticated resolution for public booking pages. Deliberately exposes only names,
   * slugs, and member display names — nothing sensitive.
   */
  async publicWorkspaceInfo(orgSlug: string, workspaceSlug: string): Promise<PublicWorkspaceInfo> {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!organization) throw AppError.notFound('Organization');
    const workspace = await this.prisma.workspace.findUnique({
      where: { organizationId_slug: { organizationId: organization.id, slug: workspaceSlug } },
    });
    if (!workspace) throw AppError.notFound('Workspace');
    const memberships = await this.prisma.membership.findMany({
      where: { organizationId: organization.id },
      select: { userId: true, displayName: true },
      orderBy: { createdAt: 'asc' },
    });
    return {
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        logoDataUrl: organization.logoDataUrl ?? null,
      },
      workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug },
      staff: memberships.map((m) => ({
        userId: m.userId,
        displayName: this.pii.decrypt(m.displayName),
      })),
    };
  }

  async create(
    user: AuthUser,
    input: CreateOrganizationInput,
    correlationId?: string,
  ): Promise<OrganizationWithRole> {
    const base = input.slug ?? deriveSlug(input.name);
    const attempts = input.slug ? 1 : DERIVED_SLUG_ATTEMPTS;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const slug = attempt === 0 ? base : `${base.slice(0, 43)}-${randomBytes(2).toString('hex')}`;
      try {
        const organization = await this.prisma.organization.create({
          data: {
            name: input.name,
            slug,
            createdBy: user.id,
            memberships: {
              create: {
                userId: user.id,
                email: this.pii.encrypt(user.email.toLowerCase()),
                displayName: this.pii.encrypt(user.name || user.email),
                role: 'owner',
              },
            },
            workspaces: { create: DEFAULT_WORKSPACE },
          },
        });
        await this.events.publish(
          'organization.created',
          {
            organizationId: organization.id,
            name: organization.name,
            slug: organization.slug,
            createdBy: user.id,
          },
          correlationId,
        );
        await this.events.publish(
          'organization.member_added',
          { organizationId: organization.id, userId: user.id, role: 'owner' },
          correlationId,
        );
        return toOrganization(organization, 'owner');
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw AppError.conflict(
      ERROR_CODES.ORGANIZATION_SLUG_TAKEN,
      'An organization with this slug already exists',
    );
  }

  async listForUser(userId: string, query: PageQuery): Promise<Paginated<OrganizationWithRole>> {
    const page = pageParams(query.page, query.pageSize);
    const [memberships, total] = await Promise.all([
      this.prisma.membership.findMany({
        where: { userId },
        include: { organization: true },
        orderBy: [{ organization: { name: 'asc' } }, { organizationId: 'asc' }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.membership.count({ where: { userId } }),
    ]);
    return paginated(
      memberships.map((m) => toOrganization(m.organization, m.role)),
      total,
      page,
    );
  }

  async get(organizationId: string, userId: string): Promise<OrganizationWithRole> {
    const membership = await this.access.requireMembership(organizationId, userId);
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
    });
    return toOrganization(organization, membership.role);
  }

  async update(
    organizationId: string,
    userId: string,
    input: UpdateOrganizationInput,
  ): Promise<OrganizationWithRole> {
    const membership = await this.access.requirePermission(
      organizationId,
      userId,
      'organization:update',
    );
    const smtp = input.smtp ?? undefined;
    const organization = await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.logoDataUrl !== undefined ? { logoDataUrl: input.logoDataUrl } : {}),
        ...(input.country !== undefined ? { country: input.country?.toUpperCase() ?? null } : {}),
        ...(smtp
          ? {
              smtpHost: smtp.host === undefined ? undefined : smtp.host,
              smtpPort: smtp.port === undefined ? undefined : smtp.port,
              smtpSecure: smtp.secure === undefined ? undefined : smtp.secure,
              smtpUsername: smtp.username === undefined ? undefined : smtp.username,
              smtpPassword:
                smtp.password === undefined || smtp.password === null
                  ? smtp.password
                  : this.secrets.encrypt(smtp.password),
              smtpFromEmail: smtp.fromEmail === undefined ? undefined : smtp.fromEmail,
              smtpFromName: smtp.fromName === undefined ? undefined : smtp.fromName,
            }
          : {}),
      },
    });
    return toOrganization(organization, membership.role);
  }

  async listWorkspaces(organizationId: string, userId: string): Promise<Workspace[]> {
    await this.access.requirePermission(organizationId, userId, 'workspace:read');
    const workspaces = await this.prisma.workspace.findMany({
      where: { organizationId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return workspaces.map(toWorkspace);
  }

  async createWorkspace(
    organizationId: string,
    userId: string,
    input: CreateWorkspaceInput,
  ): Promise<Workspace> {
    await this.access.requirePermission(organizationId, userId, 'workspace:manage');
    try {
      const workspace = await this.prisma.workspace.create({
        data: { organizationId, name: input.name, slug: input.slug ?? deriveSlug(input.name) },
      });
      return toWorkspace(workspace);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw AppError.conflict(
        ERROR_CODES.WORKSPACE_SLUG_TAKEN,
        'A workspace with this slug already exists in the organization',
      );
    }
  }

  async updateWorkspace(
    organizationId: string,
    userId: string,
    workspaceId: string,
    input: UpdateWorkspaceInput,
  ): Promise<Workspace> {
    await this.access.requirePermission(organizationId, userId, 'workspace:manage');
    const existing = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, organizationId },
    });
    if (!existing) throw AppError.notFound('Workspace');
    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { name: input.name, slug: input.slug ?? deriveSlug(input.name) },
    });
    return toWorkspace(workspace);
  }

  /**
   * Deletes the workspace row. Product services scope their data to workspace IDs and do not
   * cascade — records become unreachable, so the UI must confirm destructive intent clearly.
   */
  async deleteWorkspace(
    organizationId: string,
    userId: string,
    workspaceId: string,
  ): Promise<void> {
    await this.access.requirePermission(organizationId, userId, 'workspace:manage');
    const existing = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, organizationId },
    });
    if (!existing) throw AppError.notFound('Workspace');
    await this.prisma.workspace.delete({ where: { id: workspaceId } });
  }
  /** Service-to-service lookup: which organization owns a workspace. */
  async workspaceOrganization(workspaceId: string): Promise<{ organizationId: string }> {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { organizationId: true },
    });
    if (!workspace) throw AppError.notFound('Workspace');
    return { organizationId: workspace.organizationId };
  }

  /**
   * Org-scoped transactional mail for product services (etc., etc.).
   * Any org member may send; delivery resolves org SMTP over the platform default and
   * degrades to { sent: false } when unconfigured.
   */
  async sendMail(
    organizationId: string,
    userId: string,
    message: SendMailInput,
  ): Promise<SendMailResult> {
    await this.access.requireMembership(organizationId, userId);
    return this.mail.send(organizationId, message);
  }
}
