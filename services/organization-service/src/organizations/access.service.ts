import { Injectable } from '@nestjs/common';
import { hasOrgPermission, type OrgPermission } from '@kbuddy/auth';
import { AppError } from '@kbuddy/utilities';
import type { Membership } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

/**
 * The single place tenant isolation is decided. Every organization-scoped operation resolves the
 * caller's membership here first; non-members get the same 404 as a missing organization so that
 * organization IDs cannot be probed.
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  async requireMembership(organizationId: string, userId: string): Promise<Membership> {
    const membership = await this.prisma.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership) throw AppError.notFound('Organization');
    return membership;
  }

  async requirePermission(
    organizationId: string,
    userId: string,
    permission: OrgPermission,
  ): Promise<Membership> {
    const membership = await this.requireMembership(organizationId, userId);
    if (!hasOrgPermission(membership.role, permission)) throw AppError.forbidden();
    return membership;
  }
}
