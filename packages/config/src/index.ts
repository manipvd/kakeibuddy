import { z } from 'zod';

export class EnvValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment configuration:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'EnvValidationError';
  }
}

export function loadEnv<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined> = process.env,
): z.infer<S> {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return result.data;
}

export const port = (fallback: number) =>
  z.coerce.number().int().min(1).max(65535).default(fallback);

export const nodeEnv = z.enum(['development', 'test', 'production']).default('development');

export const oidcEnv = {
  OIDC_ISSUER: z.url(),
  OIDC_AUDIENCE: z.string().min(1),
};
