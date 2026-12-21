import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { EnvValidationError, loadEnv, port } from './index.js';

const schema = z.object({ PORT: port(4000), DATABASE_URL: z.url() });

describe('loadEnv', () => {
  it('coerces values and applies defaults', () => {
    expect(loadEnv(schema, { DATABASE_URL: 'postgresql://localhost/db' })).toEqual({
      PORT: 4000,
      DATABASE_URL: 'postgresql://localhost/db',
    });
    expect(loadEnv(schema, { PORT: '5001', DATABASE_URL: 'postgresql://localhost/db' }).PORT).toBe(
      5001,
    );
  });

  it('reports every invalid variable by name', () => {
    expect(() => loadEnv(schema, { PORT: 'abc' })).toThrowError(EnvValidationError);
    try {
      loadEnv(schema, { PORT: 'abc' });
    } catch (error) {
      const issues = (error as EnvValidationError).issues.join('\n');
      expect(issues).toContain('PORT');
      expect(issues).toContain('DATABASE_URL');
    }
  });
});
