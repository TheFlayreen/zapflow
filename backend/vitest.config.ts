import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    // Deterministic config for tests; real values never needed here.
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-at-least-8',
      GITHUB_CLIENT_ID: 'test-client-id',
      GITHUB_CLIENT_SECRET: 'test-client-secret',
      FRONTEND_URL: 'http://localhost:4200',
      API_URL: 'http://localhost:3000',
      PUBLIC_URL: 'https://zapflow.test',
      GITHUB_WEBHOOK_SECRET: 'test-webhook-secret',
    },
  },
});
