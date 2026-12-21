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
} from './capture/access.service.js';
import { CaptureController } from './capture/capture.controller.js';
import { CaptureService } from './capture/capture.service.js';
import { RECEIPT_OCR, TesseractReceiptOcr, type ReceiptOcr } from './capture/ocr.js';
import { HealthController } from './health.controller.js';
import { PrismaService, type PrismaAdapter } from './prisma.service.js';

export interface AppModuleOptions {
  env: Env;
  databaseAdapter: PrismaAdapter;
  organizationApi?: ServiceApiOptions;
  financeApi?: ServiceApiOptions;
  /** Test seam. */
  tokenVerifier?: TokenVerifier;
  /** Test seam — stub OCR for receipt_image jobs. */
  receiptOcr?: ReceiptOcr;
}

@Module({})
export class AppModule {
  static forRoot({
    env,
    databaseAdapter,
    organizationApi,
    financeApi,
    tokenVerifier,
    receiptOcr,
  }: AppModuleOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ServiceKitModule.forRoot({
          serviceName: 'capture-service',
          oidc: { issuer: env.OIDC_ISSUER, audience: env.OIDC_AUDIENCE },
          rabbitmqUrl: env.RABBITMQ_URL,
          logLevel: env.LOG_LEVEL,
          tokenVerifier,
        }),
      ],
      controllers: [HealthController, CaptureController],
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
        {
          provide: RECEIPT_OCR,
          ...(receiptOcr ? { useValue: receiptOcr } : { useClass: TesseractReceiptOcr }),
        },
        CaptureService,
      ],
    };
  }
}
