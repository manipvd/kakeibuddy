import { Injectable } from '@nestjs/common';
import type { AuthUser } from '@kbuddy/auth';
import { EventPublisher, PiiService } from '@kbuddy/service-kit';
import type { UpdateProfileInput, UserProfile } from '@kbuddy/types';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventPublisher,
    private readonly pii: PiiService,
  ) {}

  private toProfile(user: User): UserProfile {
    return {
      id: user.id,
      email: this.pii.decrypt(user.email),
      displayName: this.pii.decrypt(user.displayName),
      avatarUrl: user.avatarUrl,
      phone: user.phone ? this.pii.decrypt(user.phone) : null,
      locale: user.locale,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  /** Emails are stored lowercase so deterministic ciphertext stays case-insensitive. */
  private encEmail(email: string): string {
    return email ? this.pii.encrypt(email.toLowerCase()) : email;
  }

  /**
   * Returns the caller's profile, creating it from token claims on first sight and keeping the
   * email in step with the identity provider afterwards.
   */
  async getOrProvision(authUser: AuthUser, correlationId?: string): Promise<UserProfile> {
    return this.toProfile(await this.ensureRecord(authUser, correlationId));
  }

  async update(
    authUser: AuthUser,
    input: UpdateProfileInput,
    correlationId?: string,
  ): Promise<UserProfile> {
    await this.ensureRecord(authUser, correlationId);
    const user = await this.prisma.user.update({
      where: { id: authUser.id },
      data: {
        ...(input.displayName !== undefined && {
          displayName: this.pii.encrypt(input.displayName.trim()),
        }),
        ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
        ...(input.locale !== undefined && { locale: input.locale }),
      },
    });
    await this.events.publish(
      'identity.user_profile_updated',
      {
        userId: user.id,
        email: this.pii.decrypt(user.email),
        displayName: this.pii.decrypt(user.displayName),
      },
      correlationId,
    );
    return this.toProfile(user);
  }

  async ensureRecord(authUser: AuthUser, correlationId?: string): Promise<User> {
    const existing = await this.prisma.user.findUnique({ where: { id: authUser.id } });
    if (existing) {
      const encryptedEmail = this.encEmail(authUser.email);
      if (!authUser.email || existing.email === encryptedEmail) return existing;
      return this.prisma.user.update({
        where: { id: authUser.id },
        data: { email: encryptedEmail },
      });
    }

    const created = await this.prisma.user.createMany({
      data: [
        {
          id: authUser.id,
          email: this.encEmail(authUser.email),
          displayName: this.pii.encrypt(authUser.name || authUser.email),
        },
      ],
      skipDuplicates: true,
    });
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: authUser.id } });
    if (created.count === 1) {
      await this.events.publish(
        'identity.user_registered',
        {
          userId: user.id,
          email: this.pii.decrypt(user.email),
          displayName: this.pii.decrypt(user.displayName),
        },
        correlationId,
      );
    }
    return user;
  }
}
