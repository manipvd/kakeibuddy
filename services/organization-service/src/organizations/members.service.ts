import { Injectable } from '@nestjs/common';
import { canManageRole } from '@kbuddy/auth';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import type { Membership, OrgRole, PageQuery, Paginated } from '@kbuddy/types';
import { AppError, ERROR_CODES, pageParams, paginated } from '@kbuddy/utilities';
import { PrismaService } from '../prisma.service.js';
import { AccessService } from './access.service.js';
import { toMembership } from './mappers.js';

const lastOwner = () =>
  AppError.conflict(ERROR_CODES.LAST_OWNER, 'An organization must keep at least one owner');

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly events: EventPublisher,
    private readonly pii: PiiService,
  ) {}

  async list(
    organizationId: string,
    userId: string,
    query: PageQuery,
  ): Promise<Paginated<Membership>> {
    await this.access.requirePermission(organizationId, userId, 'member:read');
    const page = pageParams(query.page, query.pageSize);
    const [members, total] = await Promise.all([
      this.prisma.membership.findMany({
        where: { organizationId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: page.skip,
        take: page.take,
      }),
      this.prisma.membership.count({ where: { organizationId } }),
    ]);
    return paginated(
      members.map((m) => toMembership(m, this.pii)),
      total,
      page,
    );
  }

  async updateRole(
    organizationId: string,
    actorId: string,
    targetUserId: string,
    role: OrgRole,
  ): Promise<Membership> {
    const actor = await this.access.requirePermission(organizationId, actorId, 'member:manage');

    return this.prisma.$transaction(async (tx) => {
      const target = await this.lockMember(tx, organizationId, targetUserId);
      if (!canManageRole(actor.role, target.role) || !canManageRole(actor.role, role)) {
        throw AppError.forbidden();
      }
      if (target.role === 'owner' && role !== 'owner') {
        await this.assertAnotherOwner(tx, organizationId);
      }
      const updated = await tx.membership.update({ where: { id: target.id }, data: { role } });
      return toMembership(updated, this.pii);
    });
  }

  async remove(
    organizationId: string,
    actorId: string,
    targetUserId: string,
    correlationId?: string,
  ): Promise<void> {
    const actor = await this.access.requireMembership(organizationId, actorId);
    const leaving = actorId === targetUserId;
    if (!leaving && actor.role === 'member') throw AppError.forbidden();

    await this.prisma.$transaction(async (tx) => {
      const target = await this.lockMember(tx, organizationId, targetUserId);
      if (!leaving && !canManageRole(actor.role, target.role)) throw AppError.forbidden();
      if (target.role === 'owner') await this.assertAnotherOwner(tx, organizationId);
      await tx.membership.delete({ where: { id: target.id } });
    });
    await this.events.publish(
      'organization.member_removed',
      { organizationId, userId: targetUserId },
      correlationId,
    );
  }

  /**
   * Locks every owner row of the organization before reading the target, so two concurrent
   * demotions or removals cannot both conclude that another owner remains.
   */
  private async lockMember(tx: Tx, organizationId: string, userId: string) {
    await tx.$queryRaw`SELECT id FROM memberships WHERE organization_id = ${organizationId} AND role = 'owner' ORDER BY id FOR UPDATE`;
    const target = await tx.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!target) throw AppError.notFound('Member');
    return target;
  }

  private async assertAnotherOwner(tx: Tx, organizationId: string) {
    const owners = await tx.membership.count({ where: { organizationId, role: 'owner' } });
    if (owners <= 1) throw lastOwner();
  }
}

type Tx = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];
