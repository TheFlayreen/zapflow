import { z } from 'zod';

/**
 * Single source of truth for configuration. Validated once at startup so the
 * app fails fast with a readable message instead of breaking at request time.
 * GitHub / Copilot values are optional here so the skeleton boots before
 * those features are configured; the features themselves check for them.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  FRONTEND_URL: z.url().default('http://localhost:4200'),
  /** Backend URL as the browser sees it (OAuth callback). */
  API_URL: z.url().default('http://localhost:3000'),
  /** Backend URL GitHub can reach for webhooks (smee/ngrok in dev). */
  PUBLIC_URL: z.url().default('http://localhost:3000'),
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/zapflow'),
  JWT_SECRET: z.string().min(8).default('dev-only-secret-change-me'),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

function loadEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error('Invalid environment configuration:\n', z.prettifyError(parsed.error));
    process.exit(1);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.JWT_SECRET.startsWith('dev-only')) {
    console.error('JWT_SECRET must be set in production');
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();
