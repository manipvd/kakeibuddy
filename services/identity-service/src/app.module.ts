import { Module, type DynamicModule } from '@nestjs/common';
import type { TokenVerifier } from '@kbuddy/auth';
import { PiiService, ServiceKitModule } from '@kbuddy/service-kit';
import type { Env } from './env.js';
import { HealthController } from './health.controller.js';
import { PrismaService, type PrismaAdapter } from './prisma.service.js';
import {
  KEYCLOAK_ADMIN_OPTIONS,
  KeycloakAdminClient,
  type KeycloakAdminOptions,
} from './sessions/keycloak-admin.client.js';
import { SessionsController } from './sessions/sessions.controller.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';
import { MailService } from './verification/mail.service.js';
import { VerificationController } from './verification/verification.controller.js';
import { CODE_GENERATOR, VerificationService } from './verification/verification.service.js';
import { randomInt } from 'node:crypto';

export const IDENTITY_ENV = Symbol('IDENTITY_ENV');

export interface AppModuleOptions {
  env: Env;
  databaseAdapter: PrismaAdapter;
  /** Test seams. */
  tokenVerifier?: TokenVerifier;
  fetch?: typeof fetch;
  codeGenerator?: () => string;
}

@Module({})
export class AppModule {
  static forRoot({
    env,
    databaseAdapter,
    tokenVerifier,
    fetch,
    codeGenerator,
  }: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ServiceKitModule.forRoot({
          serviceName: 'identity-service',
          oidc: { issuer: env.OIDC_ISSUER, audience: env.OIDC_AUDIENCE },
          rabbitmqUrl: env.RABBITMQ_URL,
          logLevel: env.LOG_LEVEL,
          tokenVerifier,
        }),
      ],
      controllers: [HealthController, UsersController, SessionsController, VerificationController],
      providers: [
        { provide: PrismaService, useFactory: () => new PrismaService(databaseAdapter) },
        {
          provide: KEYCLOAK_ADMIN_OPTIONS,
          useValue: {
            baseUrl: env.KEYCLOAK_BASE_URL,
            realm: env.KEYCLOAK_REALM,
            clientId: env.KEYCLOAK_CLIENT_ID,
            clientSecret: env.KEYCLOAK_CLIENT_SECRET,
            fetch,
          } satisfies KeycloakAdminOptions,
        },
        KeycloakAdminClient,
        {
          provide: PiiService,
          useFactory: () => new PiiService(env.PII_ENCRYPTION_KEY, env.NODE_ENV),
        },
        UsersService,
        { provide: IDENTITY_ENV, useValue: env },
        {
          provide: MailService,
          useFactory: (e: Env) => new MailService(e),
          inject: [IDENTITY_ENV],
        },
        {
          provide: CODE_GENERATOR,
          useValue: codeGenerator ?? (() => String(randomInt(0, 1_000_000)).padStart(6, '0')),
        },
        VerificationService,
      ],
    };
  }
}
