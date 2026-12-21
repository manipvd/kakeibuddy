import {
  Controller,
  Get,
  Inject,
  Logger,
  Module,
  VERSION_NEUTRAL,
  type DynamicModule,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { TokenVerifier } from '@kbuddy/auth';
import { Public, ServiceKitModule, TOKEN_VERIFIER } from '@kbuddy/service-kit';
import type { Router } from 'express';
import type { Env } from './env.js';
import { createGatewayRouter } from './gateway.router.js';

const GATEWAY_ROUTER = Symbol('GATEWAY_ROUTER');
export const API_PREFIX = '/api';

@ApiExcludeController()
@Public()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'api-gateway' };
  }
}

@Module({})
export class AppModule implements NestModule {
  constructor(@Inject(GATEWAY_ROUTER) private readonly router: Router) {}

  static forRoot(options: { env: Env; tokenVerifier?: TokenVerifier }): DynamicModule {
    const { env } = options;
    return {
      module: AppModule,
      imports: [
        ServiceKitModule.forRoot({
          serviceName: 'api-gateway',
          oidc: { issuer: env.OIDC_ISSUER, audience: env.OIDC_AUDIENCE },
          logLevel: env.LOG_LEVEL,
          publishesEvents: false,
          tokenVerifier: options.tokenVerifier,
        }),
      ],
      controllers: [HealthController],
      providers: [
        {
          provide: GATEWAY_ROUTER,
          inject: [TOKEN_VERIFIER],
          useFactory: (verifier: TokenVerifier) => {
            const logger = new Logger('Gateway');
            return createGatewayRouter({
              verifier,
              routes: [
                { prefix: '/v1/users', target: env.IDENTITY_SERVICE_URL },
                { prefix: '/v1/sessions', target: env.IDENTITY_SERVICE_URL },
                { prefix: '/v1/organizations', target: env.ORGANIZATION_SERVICE_URL },
                { prefix: '/v1/invitations', target: env.ORGANIZATION_SERVICE_URL },
                { prefix: '/v1/platform', target: env.ORGANIZATION_SERVICE_URL },
                { prefix: '/v1/finance', target: env.FINANCE_SERVICE_URL },
                { prefix: '/v1/budget', target: env.BUDGET_SERVICE_URL },
                { prefix: '/v1/capture', target: env.CAPTURE_SERVICE_URL },
              ],
              publicRoutes: [],
              rateLimitPerMinute: env.RATE_LIMIT_PER_MINUTE,
              authFailureLimitPerMinute: env.AUTH_FAILURE_LIMIT_PER_MINUTE,
              upstreamTimeoutMs: env.UPSTREAM_TIMEOUT_MS,
              onUpstreamError: (err, target, correlationId) =>
                logger.error({ err, target, correlationId }, 'Upstream request failed'),
            });
          },
        },
      ],
    };
  }

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(this.router).forRoutes(API_PREFIX);
  }
}
