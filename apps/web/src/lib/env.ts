import { loadEnv } from '@kbuddy/config';
import { z } from 'zod';

const schema = z.object({
  NEXTAUTH_URL: z.url(),
  NEXTAUTH_SECRET: z.string().min(32),
  OIDC_ISSUER: z.url(),
  OIDC_CLIENT_ID: z.string().min(1),
  OIDC_CLIENT_SECRET: z.string().min(1),
  SESSION_MAX_AGE_SECONDS: z.coerce.number().int().min(300).max(2592000).default(86400),
  GATEWAY_URL: z.url(),
});

let cached: z.infer<typeof schema> | undefined;

/** Server-only. Validated lazily so that `next build` does not need runtime secrets. */
export const serverEnv = () => (cached ??= loadEnv(schema));
