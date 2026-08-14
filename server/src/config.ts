import "dotenv/config";
import { z } from "zod";

const optionalSecret = z.string().min(1).optional();
const testEnvironment = process.env.NODE_ENV === "test" || Boolean(process.env.NODE_TEST_CONTEXT);

const normalizedEnvironment = {
  ...process.env,
  APP_VERSION: process.env.APP_VERSION || process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_URL || process.env.npm_package_version || "development",
  APP_URL: process.env.APP_URL || process.env.VITE_APP_URL || (testEnvironment ? "https://app.test.invalid" : undefined),
  API_URL: process.env.API_URL || (process.env.VITE_APP_URL ? `${process.env.VITE_APP_URL.replace(/\/$/, "")}/api` : undefined) || (testEnvironment ? "https://api.test.invalid" : undefined),
  ADMIN_URL: process.env.ADMIN_URL || process.env.VITE_ADMIN_URL || process.env.VITE_APP_URL || (testEnvironment ? "https://admin.test.invalid" : undefined),
  CORS_ORIGINS: process.env.CORS_ORIGINS || process.env.VITE_APP_URL || (testEnvironment ? "https://app.test.invalid" : undefined),
  SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || (testEnvironment ? "https://test.supabase.co" : undefined),
  SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || (testEnvironment ? "test-publishable-key" : undefined),
  SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || (testEnvironment ? "test-secret-key" : undefined),
  GOOGLE_AUTH_CLIENT_ID: process.env.GOOGLE_AUTH_CLIENT_ID || process.env.VITE_GOOGLE_AUTH_CLIENT_ID,
  DATABASE_URL: process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || (testEnvironment ? "postgresql://test:test@localhost:5432/test" : undefined),
  BACKGROUND_JOBS_MODE: process.env.BACKGROUND_JOBS_MODE || "opportunistic",
  WORKER_REQUIRED: process.env.WORKER_REQUIRED || (process.env.BACKGROUND_JOBS_MODE === "dedicated" ? "true" : "false"),
};

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_VERSION: z.string().min(1).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(8787),
  LOG_LEVEL: z.string().default("info"),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  ADMIN_URL: z.string().url(),
  CORS_ORIGINS: z.string().min(1),
  SUPABASE_URL: z.string().url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  BACKGROUND_JOBS_MODE: z.enum(["opportunistic", "dedicated"]).default("opportunistic"),
  WORKER_REQUIRED: z.enum(["true", "false"]).transform((value) => value === "true"),
  CRON_SECRET: optionalSecret,
  R2_ACCOUNT_ID: optionalSecret,
  R2_ACCESS_KEY_ID: optionalSecret,
  R2_SECRET_ACCESS_KEY: optionalSecret,
  R2_BUCKET: z.string().default("nexboard-assets"),
  R2_ENDPOINT: z.string().url().optional(),
  OFFICE_URL: z.string().url().optional(),
  OFFICE_JWT_SECRET: optionalSecret,
  OFFICE_MAX_FILE_BYTES: z.coerce.number().int().positive().default(150 * 1024 * 1024),
  OFFICE_CALLBACK_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  GOOGLE_CLIENT_ID: optionalSecret,
  GOOGLE_CLIENT_SECRET: optionalSecret,
  GOOGLE_OAUTH_REDIRECT_URL: z.string().url().optional(),
  GOOGLE_PICKER_API_KEY: optionalSecret,
  GOOGLE_AUTH_CLIENT_ID: optionalSecret,
  GOOGLE_CALENDAR_CLIENT_ID: optionalSecret,
  GOOGLE_CALENDAR_CLIENT_SECRET: optionalSecret,
  GOOGLE_CALENDAR_OAUTH_REDIRECT_URL: z.string().url().optional(),
  CLICKUP_CLIENT_ID: optionalSecret,
  CLICKUP_CLIENT_SECRET: optionalSecret,
  CLICKUP_OAUTH_REDIRECT_URL: z.string().url().optional(),
  STRIPE_SECRET_KEY: optionalSecret,
  STRIPE_WEBHOOK_SECRET: optionalSecret,
  STRIPE_PUBLISHABLE_KEY: optionalSecret,
  STRIPE_PRICE_PRO_MONTHLY: optionalSecret,
  STRIPE_PRICE_PRO_YEARLY: optionalSecret,
  STRIPE_PRICE_ULTRA_MONTHLY: optionalSecret,
  STRIPE_PRICE_ULTRA_YEARLY: optionalSecret,
  STRIPE_PRICE_BUSINESS_MONTHLY: optionalSecret,
  STRIPE_PRICE_BUSINESS_YEARLY: optionalSecret,
  INTEGRATION_TOKEN_ENCRYPTION_KEY: optionalSecret,
  SHARE_SECRET_ENCRYPTION_KEY: optionalSecret,
  EMAIL_PROVIDER: z.string().default("resend"),
  EMAIL_API_KEY: optionalSecret,
  EMAIL_FROM: z.string().default("NexBoard <notifications@nexboard.ca>"),
  CONTACT_EMAIL: z.string().email().default("nexboard@valentara.ca"),
  CAREERS_EMAIL: z.string().email().default("careers@valentara.ca"),
  AI_PROVIDER: z.string().default("openai"),
  AI_API_KEY: optionalSecret,
  AI_MODEL: z.string().default("gpt-5-mini"),
  AI_MODEL_FREE: optionalSecret,
  AI_MODEL_PRO: optionalSecret,
  AI_MODEL_ULTRA: optionalSecret,
  AI_MODEL_BUSINESS: optionalSecret,
  AI_MODEL_ENTERPRISE: optionalSecret,
});

const parsed = schema.safeParse(normalizedEnvironment);
if (!parsed.success) {
  const lines = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid NexBoard server configuration:\n${lines}`);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),
  isProduction: parsed.data.NODE_ENV === "production",
};

export function requireConfigured(name: keyof typeof env, value: unknown) {
  if (!value) throw Object.assign(new Error(`${String(name)} is not configured.`), { statusCode: 503, code: "SERVICE_NOT_CONFIGURED" });
  return value;
}
