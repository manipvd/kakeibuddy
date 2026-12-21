import { loadEnv, nodeEnv, oidcEnv, port } from '@kbuddy/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: nodeEnv,
  PORT: port(4101),
  LOG_LEVEL: z.string().default('info'),
  DATABASE_URL: z.url(),
  ...oidcEnv,
  KEYCLOAK_BASE_URL: z.url(),
  KEYCLOAK_REALM: z.string().min(1),
  KEYCLOAK_CLIENT_ID: z.string().min(1),
  KEYCLOAK_CLIENT_SECRET: z.string().min(1),
  RABBITMQ_URL: z.url().optional(),
  /// 32 bytes as 64 hex characters — encrypts user PII stored in the database.
  PII_ENCRYPTION_KEY: z.string().optional(),
  /// Platform SMTP for verification codes. In development, unset means codes are logged instead.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USERNAME: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM_EMAIL: z.string().optional(),
  SMTP_FROM_NAME: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export const readEnv = (source?: Record<string, string | undefined>): Env =>
  loadEnv(schema, source);
