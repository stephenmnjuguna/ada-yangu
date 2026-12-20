import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./lab/tests/setup.ts'],
    include: ['lab/tests/**/*.test.ts'],
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});