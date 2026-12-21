import { loadEnv, nodeEnv, oidcEnv, port } from '@kbuddy/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: nodeEnv,
  PORT: port(4100),
  LOG_LEVEL: z.string().default('info'),
  ...oidcEnv,
  IDENTITY_SERVICE_URL: z.url(),
  ORGANIZATION_SERVICE_URL: z.url(),
  FINANCE_SERVICE_URL: z.url(),
  BUDGET_SERVICE_URL: z.url(),
  CAPTURE_SERVICE_URL: z.url(),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),
  AUTH_FAILURE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(30),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
});

export type Env = z.infer<typeof schema>;

export const readEnv = (source?: Record<string, string | undefined>): Env =>
  loadEnv(schema, source);
