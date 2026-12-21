import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { createTokenVerifier, type TokenVerifier } from '@kbuddy/auth';
import { CORRELATION_HEADER, resolveCorrelationId } from '@kbuddy/utilities';
import { LoggerModule } from 'nestjs-pino';
import { AuthGuard, TOKEN_VERIFIER } from './auth.js';
import { ErrorResponseFilter } from './error.filter.js';
import { EVENT_PUBLISHER_OPTIONS, EventPublisher, type EventPublisherOptions } from './events.js';

export interface ServiceKitOptions {
  serviceName: string;
  oidc: { issuer: string; audience: string };
  rabbitmqUrl?: string;
  /** Set to false for services that never publish domain events. Defaults to true. */
  publishesEvents?: boolean;
  logLevel?: string;
  /** Replaces JWKS-backed verification; intended for tests. */
  tokenVerifier?: TokenVerifier;
}

@Global()
@Module({})
export class ServiceKitModule {
  static forRoot(options: ServiceKitOptions): DynamicModule {
    const events = options.publishesEvents ?? true;
    return {
      module: ServiceKitModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: {
            name: options.serviceName,
            level: options.logLevel ?? 'info',
            genReqId: (req, res) => {
              const id = resolveCorrelationId(req.headers[CORRELATION_HEADER]);
              res.setHeader(CORRELATION_HEADER, id);
              return id;
            },
            customAttributeKeys: { reqId: 'correlationId' },
            redact: ['req.headers.authorization', 'req.headers.cookie'],
            autoLogging: { ignore: (req) => req.url === '/health' },
          },
        }),
      ],
      providers: [
        {
          provide: TOKEN_VERIFIER,
          useValue: options.tokenVerifier ?? createTokenVerifier(options.oidc),
        },
        ...(events
          ? [
              {
                provide: EVENT_PUBLISHER_OPTIONS,
                useValue: {
                  url: options.rabbitmqUrl,
                  source: options.serviceName,
                } satisfies EventPublisherOptions,
              },
              EventPublisher,
            ]
          : []),
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: ErrorResponseFilter },
      ],
      exports: [TOKEN_VERIFIER, ...(events ? [EventPublisher] : [])],
    };
  }
}
