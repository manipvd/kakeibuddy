import { loadEnv, nodeEnv, oidcEnv, port } from '@kbuddy/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: nodeEnv,
  PORT: port(4105),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.url(),
  ...oidcEnv,
  ORGANIZATION_SERVICE_URL: z.url(),
  FINANCE_SERVICE_URL: z.url(),
  RABBITMQ_URL: z.url().optional(),
  /// Shared secret for service-to-service calls (x-service-key header).
  INTERNAL_SERVICE_KEY: z.string().optional(),
  /// 32 bytes as 64 hex characters — encrypts captured source text and drafts.
  PII_ENCRYPTION_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export const readEnv = (source?: Record<string, string | undefined>): Env =>
  loadEnv(schema, source);
