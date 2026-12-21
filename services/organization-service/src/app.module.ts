import { Module, type DynamicModule } from '@nestjs/common';
import type { TokenVerifier } from '@kbuddy/auth';
import { EventPublisher, PiiService, ServiceKitModule } from '@kbuddy/service-kit';
import type { Env } from './env.js';
import { HealthController } from './health.controller.js';
import { AccessService } from './organizations/access.service.js';
import { InvitationsController } from './organizations/invitations.controller.js';
import { InvitationsService } from './organizations/invitations.service.js';
import { MailService } from './organizations/mail.service.js';
import { MembersService } from './organizations/members.service.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { OrganizationsService } from './organizations/organizations.service.js';
import { InternalController, INTERNAL_SERVICE_KEY } from './internal/internal.controller.js';
import { PlatformSettingsController } from './organizations/platform-settings.controller.js';
import { PlatformSettingsService } from './organizations/platform-settings.service.js';
import { PublicOrganizationsController } from './organizations/public.controller.js';
import { SecretsService } from './organizations/secrets.service.js';
import { PrismaService, type PrismaAdapter } from './prisma.service.js';

export interface AppModuleOptions {
  env: Env;
  databaseAdapter: PrismaAdapter;
  /** Test seam. */
  tokenVerifier?: TokenVerifier;
}

@Module({})
export class AppModule {
  static forRoot({ env, databaseAdapter, tokenVerifier }: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ServiceKitModule.forRoot({
          serviceName: 'organization-service',
          oidc: { issuer: env.OIDC_ISSUER, audience: env.OIDC_AUDIENCE },
          rabbitmqUrl: env.RABBITMQ_URL,
          logLevel: env.LOG_LEVEL,
          tokenVerifier,
        }),
      ],
      controllers: [
        HealthController,
        OrganizationsController,
        InvitationsController,
        PublicOrganizationsController,
        PlatformSettingsController,
        InternalController,
      ],
      providers: [
        { provide: PrismaService, useFactory: () => new PrismaService(databaseAdapter) },
        { provide: INTERNAL_SERVICE_KEY, useValue: env.INTERNAL_SERVICE_KEY },
        AccessService,
        OrganizationsService,
        MembersService,
        MailService,
        {
          provide: PiiService,
          useFactory: () => new PiiService(env.PII_ENCRYPTION_KEY, env.NODE_ENV),
        },
        {
          provide: InvitationsService,
          useFactory: (
            prisma: PrismaService,
            access: AccessService,
            events: EventPublisher,
            mail: MailService,
            pii: PiiService,
          ) => new InvitationsService(prisma, access, events, mail, pii, env.PORTAL_BASE_URL),
          inject: [PrismaService, AccessService, EventPublisher, MailService, PiiService],
        },
        {
          provide: SecretsService,
          useFactory: () => new SecretsService(env.SETTINGS_ENCRYPTION_KEY, env.NODE_ENV),
        },
        PlatformSettingsService,
      ],
    };
  }
}
