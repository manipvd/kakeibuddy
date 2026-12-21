import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Booting the in-process Postgres dominates; leave headroom for loaded CI runners.
    hookTimeout: 180_000,
    testTimeout: 120_000,
  },
});
