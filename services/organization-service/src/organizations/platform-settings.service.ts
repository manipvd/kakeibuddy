import { Injectable } from '@nestjs/common';
import type { PlatformSmtpSettings, UpdateSmtpSettingsInput } from '@kbuddy/types';
import { PrismaService } from '../prisma.service.js';
import { SecretsService } from './secrets.service.js';

const PLATFORM_ID = 'platform';

/**
 * Platform-wide default settings — the "common" level organizations inherit. There is no
 * platform-admin role yet, so writes are open to any authenticated user (same caveat as the
 * finance common settings).
 */
@Injectable()
export class PlatformSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretsService,
  ) {}

  async getSmtp(): Promise<PlatformSmtpSettings> {
    const row = await this.prisma.platformSettings.findUnique({ where: { id: PLATFORM_ID } });
    return {
      host: row?.smtpHost ?? null,
      port: row?.smtpPort ?? null,
      secure: row?.smtpSecure ?? null,
      username: row?.smtpUsername ?? null,
      fromEmail: row?.smtpFromEmail ?? null,
      fromName: row?.smtpFromName ?? null,
      hasPassword: Boolean(row?.smtpPassword),
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  }

  async updateSmtp(input: UpdateSmtpSettingsInput): Promise<PlatformSmtpSettings> {
    const data = {
      smtpHost: input.host,
      smtpPort: input.port,
      smtpSecure: input.secure,
      smtpUsername: input.username,
      smtpPassword:
        input.password === undefined || input.password === null
          ? input.password
          : this.secrets.encrypt(input.password),
      smtpFromEmail: input.fromEmail,
      smtpFromName: input.fromName,
    };
    // undefined means "leave unchanged"; null means "clear".
    const defined = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    );
    await this.prisma.platformSettings.upsert({
      where: { id: PLATFORM_ID },
      create: { id: PLATFORM_ID, ...defined },
      update: defined,
    });
    return this.getSmtp();
  }

  /**
   * Effective SMTP config for an organization: org values win per-field, platform defaults fill
   * the gaps. Passwords are decrypted here — this is for internal mail delivery use only and the
   * result must never leave the service.
   */
  async resolveSmtp(organizationId: string) {
    const [organization, platform] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId } }),
      this.prisma.platformSettings.findUnique({ where: { id: PLATFORM_ID } }),
    ]);
    const pick = <T>(orgValue: T | null, platformValue: T | null): T | null =>
      orgValue ?? platformValue ?? null;
    const password = organization.smtpPassword ?? platform?.smtpPassword ?? null;
    return {
      host: pick(organization.smtpHost, platform?.smtpHost ?? null),
      port: pick(organization.smtpPort, platform?.smtpPort ?? null),
      secure: pick(organization.smtpSecure, platform?.smtpSecure ?? null),
      username: pick(organization.smtpUsername, platform?.smtpUsername ?? null),
      fromEmail: pick(organization.smtpFromEmail, platform?.smtpFromEmail ?? null),
      fromName: pick(organization.smtpFromName, platform?.smtpFromName ?? null),
      password:
        password && this.secrets.isEncrypted(password) ? this.secrets.decrypt(password) : password,
    };
  }
}
