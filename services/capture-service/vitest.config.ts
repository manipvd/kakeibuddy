import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Each test file boots its own in-process Postgres; concurrent cold starts can
    // exceed the default 10s hook timeout on slower machines.
    hookTimeout: 180_000,
    testTimeout: 120_000,
  },
});
