import { Module, type DynamicModule } from '@nestjs/common';
import type { TokenVerifier } from '@kbuddy/auth';
import { PiiService, ServiceKitModule } from '@kbuddy/service-kit';
import type { Env } from './env.js';
import {
  AccessService,
  ORGANIZATION_API,
  type OrganizationApiOptions,
} from './finance/access.service.js';
import { FinanceController } from './finance/finance.controller.js';
import { FinanceService } from './finance/finance.service.js';
import { HealthController } from './health.controller.js';
import { InternalController, INTERNAL_SERVICE_KEY } from './internal/internal.controller.js';
import { PrismaService, type PrismaAdapter } from './prisma.service.js';

export interface AppModuleOptions {
  env: Env;
  databaseAdapter: PrismaAdapter;
  organizationApi?: OrganizationApiOptions;
  /** Test seam. */
  tokenVerifier?: TokenVerifier;
}

@Module({})
export class AppModule {
  static forRoot({
    env,
    databaseAdapter,
    organizationApi,
    tokenVerifier,
  }: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ServiceKitModule.forRoot({
          serviceName: 'finance-service',
          oidc: { issuer: env.OIDC_ISSUER, audience: env.OIDC_AUDIENCE },
          rabbitmqUrl: env.RABBITMQ_URL,
          logLevel: env.LOG_LEVEL,
          tokenVerifier,
        }),
      ],
      controllers: [HealthController, FinanceController, InternalController],
      providers: [
        { provide: PrismaService, useFactory: () => new PrismaService(databaseAdapter) },
        {
          provide: ORGANIZATION_API,
          useValue: organizationApi ?? { baseUrl: env.ORGANIZATION_SERVICE_URL },
        },
        AccessService,
        {
          provide: PiiService,
          useFactory: () => new PiiService(env.PII_ENCRYPTION_KEY, env.NODE_ENV),
        },
        FinanceService,
        { provide: INTERNAL_SERVICE_KEY, useValue: env.INTERNAL_SERVICE_KEY },
      ],
    };
  }
}
