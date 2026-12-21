import { loadEnv, nodeEnv, oidcEnv, port } from '@kbuddy/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: nodeEnv,
  PORT: port(4104),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.url(),
  ...oidcEnv,
  ORGANIZATION_SERVICE_URL: z.url(),
  FINANCE_SERVICE_URL: z.url(),
  RABBITMQ_URL: z.url().optional(),
  /// Shared secret for service-to-service calls (x-service-key header).
  INTERNAL_SERVICE_KEY: z.string().optional(),
  /// Minutes between recurring-rule sweeps; the scheduler is disabled in tests.
  RECURRING_SWEEP_INTERVAL_MINUTES: z.coerce.number().int().min(1).default(60),
  /// 32 bytes as 64 hex characters — encrypts recurring-rule payee/notes PII.
  PII_ENCRYPTION_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export const readEnv = (source?: Record<string, string | undefined>): Env =>
  loadEnv(schema, source);
