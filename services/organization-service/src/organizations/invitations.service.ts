import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { canManageRole, type AuthUser } from '@kbuddy/auth';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import type {
  CreatedInvitation,
  CreateInvitationInput,
  Invitation,
  OrganizationWithRole,
} from '@kbuddy/types';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import { PrismaService } from '../prisma.service.js';
import { AccessService } from './access.service.js';
import { MailService } from './mail.service.js';
import { isUniqueViolation, toInvitation, toOrganization } from './mappers.js';

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const invalidInvitation = () =>
  new AppError(404, ERROR_CODES.INVITATION_NOT_FOUND, 'This invitation is invalid or has expired');

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly events: EventPublisher,
    private readonly mail: MailService,
    private readonly pii: PiiService,
    private readonly webBaseUrl: string,
  ) {}

  async create(
    organizationId: string,
    user: AuthUser,
    input: CreateInvitationInput,
    correlationId?: string,
  ): Promise<CreatedInvitation> {
    const actor = await this.access.requirePermission(organizationId, user.id, 'invitation:manage');
    if (!canManageRole(actor.role, input.role)) throw AppError.forbidden();

    const email = input.email.toLowerCase();
    // Emails are stored encrypted (deterministic) — exact-match lookups still work
    // on ciphertext of the lowercase-normalized address.
    const encryptedEmail = this.pii.encrypt(email);
    const existingMember = await this.prisma.membership.findFirst({
      where: { organizationId, email: encryptedEmail },
    });
    if (existingMember) {
      throw AppError.conflict(ERROR_CODES.ALREADY_MEMBER, 'This person is already a member');
    }

    const token = randomBytes(32).toString('base64url');
    const [, invitation] = await this.prisma.$transaction([
      this.prisma.invitation.updateMany({
        where: { organizationId, email: encryptedEmail, status: 'pending' },
        data: { status: 'revoked' },
      }),
      this.prisma.invitation.create({
        data: {
          organizationId,
          email: encryptedEmail,
          role: input.role,
          tokenHash: hashToken(token),
          invitedBy: user.id,
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
        },
      }),
    ]);

    await this.events.publish(
      'organization.invitation_created',
      {
        organizationId,
        invitationId: invitation.id,
        email,
        role: invitation.role,
        invitedBy: user.id,
        expiresAt: invitation.expiresAt.toISOString(),
      },
      correlationId,
    );

    // Best-effort delivery — the API still returns the token so the copy-link
    // flow works when SMTP is unconfigured or the send fails.
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { name: true },
    });
    const acceptUrl = `${this.webBaseUrl}/invitations/accept?token=${encodeURIComponent(token)}`;
    void this.mail.send(organizationId, {
      to: email,
      subject: `You've been invited to ${org.name}`,
      text: `Hi,\n\n${user.name || user.email} invited you to join ${org.name} on KakeiBuddy as ${invitation.role}.\n\nAccept the invitation: ${acceptUrl}\n\nThis link expires in 7 days. If you weren't expecting this, you can ignore this email.\n`,
      html: `<p>Hi,</p><p><strong>${user.name || user.email}</strong> invited you to join <strong>${org.name}</strong> on KakeiBuddy as ${invitation.role}.</p><p><a href="${acceptUrl}">Accept the invitation</a></p><p style="color:#64748b;font-size:13px">This link expires in 7 days. If you weren't expecting this, you can ignore this email.</p>`,
    });

    return { ...toInvitation(invitation, this.pii), token };
  }

  async listPending(organizationId: string, userId: string): Promise<Invitation[]> {
    await this.access.requirePermission(organizationId, userId, 'invitation:manage');
    const invitations = await this.prisma.invitation.findMany({
      where: { organizationId, status: 'pending', expiresAt: { gt: new Date() } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return invitations.map((invitation) => toInvitation(invitation, this.pii));
  }

  async revoke(organizationId: string, userId: string, invitationId: string): Promise<void> {
    await this.access.requirePermission(organizationId, userId, 'invitation:manage');
    const { count } = await this.prisma.invitation.updateMany({
      where: { id: invitationId, organizationId, status: 'pending' },
      data: { status: 'revoked' },
    });
    if (count === 0) throw AppError.notFound('Invitation');
  }

  async accept(
    user: AuthUser,
    token: string,
    correlationId?: string,
  ): Promise<OrganizationWithRole> {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { organization: true },
    });
    if (!invitation || invitation.status !== 'pending' || invitation.expiresAt <= new Date()) {
      throw invalidInvitation();
    }
    if (!user.email || user.email.toLowerCase() !== this.pii.decrypt(invitation.email)) {
      throw new AppError(
        403,
        ERROR_CODES.INVITATION_EMAIL_MISMATCH,
        'This invitation was sent to a different email address',
      );
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.invitation.updateMany({
          where: { id: invitation.id, status: 'pending' },
          data: { status: 'accepted', acceptedBy: user.id },
        });
        if (claimed.count === 0) throw invalidInvitation();
        await tx.membership.create({
          data: {
            organizationId: invitation.organizationId,
            userId: user.id,
            email: this.pii.encrypt(user.email.toLowerCase()),
            displayName: this.pii.encrypt(user.name || user.email),
            role: invitation.role,
          },
        });
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw AppError.conflict(
        ERROR_CODES.ALREADY_MEMBER,
        'You are already a member of this organization',
      );
    }

    await this.events.publish(
      'organization.member_added',
      { organizationId: invitation.organizationId, userId: user.id, role: invitation.role },
      correlationId,
    );
    return toOrganization(invitation.organization, invitation.role);
  }
}
