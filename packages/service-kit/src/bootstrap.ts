import {
  ValidationPipe,
  VersioningType,
  type DynamicModule,
  type INestApplication,
  type Type,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';

export interface ServiceBootstrapOptions {
  name: string;
  description: string;
  port: number;
  /** Serve Swagger UI at /docs and the OpenAPI document at /openapi.json. */
  docs?: boolean;
}

/** Applies the cross-cutting HTTP conventions every KakeiBuddy service shares. */
export function configureApp(app: INestApplication) {
  app.enableVersioning({ type: VersioningType.URI });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableShutdownHooks();
  // The default 100 KB JSON limit rejects max-size logo uploads (~350 KB of base64 in one field).
  // 512 KB fits exactly one largest-valid upload plus envelope, no more.
  (app as NestExpressApplication).useBodyParser('json', {
    limit: '512kb',
    // Capture the raw payload for webhook signature verification (Stripe etc.).
    // Nest's options type omits body-parser's `verify` — the runtime supports it.
    verify: (req: { rawBody?: Buffer }, _res: unknown, buf: Buffer) => {
      req.rawBody = buf;
    },
  } as Parameters<NestExpressApplication['useBodyParser']>[1]);
}

export function buildOpenApiDocument(
  app: INestApplication,
  options: Pick<ServiceBootstrapOptions, 'name' | 'description'>,
) {
  const config = new DocumentBuilder()
    .setTitle(options.name)
    .setDescription(options.description)
    .setVersion('1')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  return SwaggerModule.createDocument(app, config);
}

export async function bootstrapService(
  rootModule: Type<unknown> | DynamicModule,
  options: ServiceBootstrapOptions,
) {
  const app = await NestFactory.create<NestExpressApplication>(rootModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);
  app.disable('x-powered-by');
  configureApp(app);

  if (options.docs ?? true) {
    SwaggerModule.setup('docs', app, buildOpenApiDocument(app, options), {
      jsonDocumentUrl: 'openapi.json',
    });
  }

  await app.listen(options.port);
  logger.log(`${options.name} listening on port ${options.port}`);
  return app;
}
