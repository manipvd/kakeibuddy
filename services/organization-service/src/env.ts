import { loadEnv, nodeEnv, oidcEnv, port } from '@kbuddy/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: nodeEnv,
  PORT: port(4102),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.url(),
  ...oidcEnv,
  RABBITMQ_URL: z.url().optional(),
  /// Base URL of the web app — used to build invitation acceptance links in emails.
  PORTAL_BASE_URL: z.url().default('http://localhost:3000'),
  /// 32 bytes as 64 hex characters — encrypts secrets stored in the database.
  SETTINGS_ENCRYPTION_KEY: z.string().optional(),
  /// Shared secret for service-to-service calls (internal mail etc.). Unset disables them.
  INTERNAL_SERVICE_KEY: z.string().optional(),
  /// 32 bytes as 64 hex characters — encrypts member/invitee PII stored in the database.
  PII_ENCRYPTION_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export const readEnv = (source?: Record<string, string | undefined>): Env =>
  loadEnv(schema, source);
