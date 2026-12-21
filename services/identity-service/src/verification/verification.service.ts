import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { AuthUser } from '@kbuddy/auth';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import type { VerificationChallengeInfo, VerificationType } from '@kbuddy/types';
import { AppError, ERROR_CODES } from '@kbuddy/utilities';
import { PrismaService } from '../prisma.service.js';
import { KeycloakAdminClient } from '../sessions/keycloak-admin.client.js';
import { UsersService } from '../users/users.service.js';
import { MailService } from './mail.service.js';

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export const CODE_GENERATOR = Symbol('CODE_GENERATOR');
export type CodeGenerator = () => string;

const hash = (code: string) => createHash('sha256').update(code).digest('hex');

/**
 * OTP verification for sensitive profile changes. The payload is stored PII-encrypted and
 * the code as a SHA-256 hash; a challenge is single-use and expires after ten minutes.
 * Requesting a new challenge of the same type supersedes the previous one.
 */
@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pii: PiiService,
    private readonly mail: MailService,
    private readonly keycloak: KeycloakAdminClient,
    private readonly users: UsersService,
    private readonly events: EventPublisher,
    @Inject(CODE_GENERATOR) private readonly generateCode: CodeGenerator,
  ) {}

  async request(
    authUser: AuthUser,
    type: VerificationType,
    payload: Record<string, unknown>,
    correlationId?: string,
  ): Promise<VerificationChallengeInfo> {
    const user = await this.users.ensureRecord(authUser, correlationId);
    const currentEmail = this.pii.decrypt(user.email);

    if (type === 'email') {
      const email = String(payload.email);
      const existingId = await this.keycloak.findUserIdByEmail(email);
      if (existingId && existingId !== authUser.id) {
        throw new AppError(409, ERROR_CODES.EMAIL_TAKEN, 'This email is already registered');
      }
    }

    // One pending challenge per type — a new request supersedes the previous one.
    await this.prisma.verificationChallenge.updateMany({
      where: { userId: authUser.id, type, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    const code = this.generateCode();
    const expiresAt = new Date(Date.now() + CODE_TTL_MS);
    await this.prisma.verificationChallenge.create({
      data: {
        userId: authUser.id,
        type,
        payload: this.pii.encrypt(JSON.stringify(payload)),
        codeHash: hash(code),
        expiresAt,
      },
    });

    // Email changes verify ownership of the new address; everything else goes to the current one.
    const destination = type === 'email' ? String(payload.email) : currentEmail;
    const subject = {
      email: 'Verify your new email address',
      phone: 'Verify your phone number change',
      password: 'Verify your password change',
    }[type];
    const sent = await this.mail.sendVerificationCode(destination, code, subject);
    return { type, destination, expiresAt: expiresAt.toISOString(), sent };
  }

  async confirm(
    authUser: AuthUser,
    type: VerificationType,
    code: string,
    correlationId?: string,
  ): Promise<void> {
    const challenge = await this.prisma.verificationChallenge.findFirst({
      where: { userId: authUser.id, type, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) {
      throw new AppError(
        404,
        ERROR_CODES.VERIFICATION_NOT_FOUND,
        'No pending verification — request a new code',
      );
    }
    if (challenge.expiresAt.getTime() < Date.now()) {
      throw new AppError(
        410,
        ERROR_CODES.VERIFICATION_EXPIRED,
        'The code has expired — request a new one',
      );
    }
    if (challenge.attempts >= MAX_ATTEMPTS) {
      throw new AppError(429, ERROR_CODES.RATE_LIMITED, 'Too many attempts — request a new code');
    }
    if (challenge.codeHash !== hash(code)) {
      await this.prisma.verificationChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new AppError(400, ERROR_CODES.VERIFICATION_CODE_INVALID, 'The code does not match');
    }

    const payload = JSON.parse(this.pii.decrypt(challenge.payload)) as Record<string, unknown>;
    await this.prisma.verificationChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });
    await this.apply(authUser, type, payload, correlationId);
  }

  private async apply(
    authUser: AuthUser,
    type: VerificationType,
    payload: Record<string, unknown>,
    correlationId?: string,
  ): Promise<void> {
    if (type === 'email') {
      const email = String(payload.email);
      const existingId = await this.keycloak.findUserIdByEmail(email);
      if (existingId && existingId !== authUser.id) {
        throw new AppError(409, ERROR_CODES.EMAIL_TAKEN, 'This email is already registered');
      }
      await this.keycloak.updateUserEmail(authUser.id, email);
      const user = await this.prisma.user.update({
        where: { id: authUser.id },
        data: { email: this.pii.encrypt(email.toLowerCase()) },
      });
      await this.events.publish(
        'identity.user_email_changed',
        { userId: user.id, email },
        correlationId,
      );
      return;
    }
    if (type === 'phone') {
      const phone = payload.phone === null ? null : String(payload.phone);
      const updated = await this.prisma.user.update({
        where: { id: authUser.id },
        data: { phone: phone === null ? null : this.pii.encrypt(phone) },
      });
      await this.events.publish(
        'identity.user_profile_updated',
        {
          userId: authUser.id,
          email: this.pii.decrypt(updated.email),
          displayName: this.pii.decrypt(updated.displayName),
        },
        correlationId,
      );
      return;
    }
    // password — verified already; reset and end all other sessions so stolen cookies die.
    await this.keycloak.resetUserPassword(authUser.id, String(payload.password));
    await this.keycloak.logoutUser(authUser.id);
    await this.events.publish(
      'identity.user_password_changed',
      { userId: authUser.id },
      correlationId,
    );
  }
}
