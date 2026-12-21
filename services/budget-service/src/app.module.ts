import { Module, type DynamicModule } from '@nestjs/common';
import type { TokenVerifier } from '@kbuddy/auth';
import { PiiService, ServiceKitModule } from '@kbuddy/service-kit';
import type { Env } from './env.js';
import {
  AccessService,
  FINANCE_API,
  FinanceApi,
  ORGANIZATION_API,
  type ServiceApiOptions,
} from './budget/access.service.js';
import { BudgetController } from './budget/budget.controller.js';
import { BudgetService } from './budget/budget.service.js';
import { RECURRING_SCHEDULER_CONFIG, RecurringScheduler } from './budget/recurring.scheduler.js';
import { LoansController } from './loans/loans.controller.js';
import { LoansService } from './loans/loans.service.js';
import { HealthController } from './health.controller.js';
import { PrismaService, type PrismaAdapter } from './prisma.service.js';

export interface AppModuleOptions {
  env: Env;
  databaseAdapter: PrismaAdapter;
  organizationApi?: ServiceApiOptions;
  financeApi?: ServiceApiOptions;
  /** Test seam. */
  tokenVerifier?: TokenVerifier;
}

@Module({})
export class AppModule {
  static forRoot({
    env,
    databaseAdapter,
    organizationApi,
    financeApi,
    tokenVerifier,
  }: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ServiceKitModule.forRoot({
          serviceName: 'budget-service',
          oidc: { issuer: env.OIDC_ISSUER, audience: env.OIDC_AUDIENCE },
          rabbitmqUrl: env.RABBITMQ_URL,
          logLevel: env.LOG_LEVEL,
          tokenVerifier,
        }),
      ],
      controllers: [HealthController, BudgetController, LoansController],
      providers: [
        { provide: PrismaService, useFactory: () => new PrismaService(databaseAdapter) },
        {
          provide: ORGANIZATION_API,
          useValue: organizationApi ?? {
            baseUrl: env.ORGANIZATION_SERVICE_URL,
            serviceKey: env.INTERNAL_SERVICE_KEY,
          },
        },
        {
          provide: FINANCE_API,
          useValue: financeApi ?? {
            baseUrl: env.FINANCE_SERVICE_URL,
            serviceKey: env.INTERNAL_SERVICE_KEY,
          },
        },
        AccessService,
        FinanceApi,
        {
          provide: PiiService,
          useFactory: () => new PiiService(env.PII_ENCRYPTION_KEY, env.NODE_ENV),
        },
        BudgetService,
        LoansService,
        RecurringScheduler,
        {
          provide: RECURRING_SCHEDULER_CONFIG,
          useValue: {
            intervalMinutes: env.RECURRING_SWEEP_INTERVAL_MINUTES,
            nodeEnv: env.NODE_ENV,
          },
        },
      ],
    };
  }
}
