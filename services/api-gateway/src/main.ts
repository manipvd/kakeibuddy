import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CORRELATION_HEADER } from '@kbuddy/utilities';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { readEnv } from './env.js';

const env = readEnv();

const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot({ env }), {
  bufferLogs: true,
  bodyParser: false,
});
const logger = app.get(Logger);
app.useLogger(logger);
app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY_HOPS);
if (env.CORS_ORIGINS.length > 0) {
  app.enableCors({
    origin: env.CORS_ORIGINS,
    allowedHeaders: ['authorization', 'content-type', CORRELATION_HEADER],
    exposedHeaders: [CORRELATION_HEADER],
    maxAge: 600,
  });
}
app.enableShutdownHooks();

await app.listen(env.PORT);
logger.log(`KakeiBuddy API Gateway listening on port ${env.PORT}`);
