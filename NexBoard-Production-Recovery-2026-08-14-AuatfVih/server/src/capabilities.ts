import { env } from "./config.js";

export type CapabilityStatus = {
  available: boolean;
  state: "available" | "not_configured";
  reason?: string;
};

const configured = (values: unknown[], reason: string): CapabilityStatus => {
  const available = values.every(Boolean);
  return available ? { available, state: "available" } : { available, state: "not_configured", reason };
};

const PROVIDER_VARIABLES = Object.freeze({
  stripe: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_PRO_MONTHLY", "STRIPE_PRICE_PRO_YEARLY", "STRIPE_PRICE_ULTRA_MONTHLY", "STRIPE_PRICE_ULTRA_YEARLY", "STRIPE_PRICE_BUSINESS_MONTHLY", "STRIPE_PRICE_BUSINESS_YEARLY"],
  googleSignIn: ["GOOGLE_AUTH_CLIENT_ID"],
  googleDrive: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_OAUTH_REDIRECT_URL", "GOOGLE_PICKER_API_KEY", "INTEGRATION_TOKEN_ENCRYPTION_KEY"],
  googleCalendar: ["GOOGLE_CALENDAR_CLIENT_ID", "GOOGLE_CALENDAR_CLIENT_SECRET", "GOOGLE_CALENDAR_OAUTH_REDIRECT_URL", "INTEGRATION_TOKEN_ENCRYPTION_KEY"],
  clickUp: ["CLICKUP_CLIENT_ID", "CLICKUP_CLIENT_SECRET", "CLICKUP_OAUTH_REDIRECT_URL", "INTEGRATION_TOKEN_ENCRYPTION_KEY"],
  email: ["EMAIL_API_KEY", "EMAIL_FROM"],
  office: ["OFFICE_URL", "OFFICE_JWT_SECRET"],
  ai: ["AI_API_KEY", "AI_MODEL_FREE", "AI_MODEL_PRO", "AI_MODEL_ULTRA", "AI_MODEL_BUSINESS", "AI_MODEL_ENTERPRISE"],
} as const);

const missingVariables = (names: readonly string[]) => names.filter((name) => !env[name as keyof typeof env]);

export function protectedCapabilityDiagnostics() {
  const providers = Object.fromEntries(Object.entries(PROVIDER_VARIABLES).map(([provider, names]) => {
    const missing = missingVariables(names);
    return [provider, { available: missing.length === 0, state: missing.length ? "not_configured" : "available", missingVariables: missing }];
  }));
  return {
    version: 1,
    buildId: env.APP_VERSION,
    generatedAt: new Date().toISOString(),
    providers,
  };
}

/**
 * Public, secret-free provider truth. Marketing and product UI consume this
 * rather than inferring availability from buttons or browser build variables.
 */
export function publicCapabilities() {
  const stripe = configured([
    env.STRIPE_SECRET_KEY,
    env.STRIPE_WEBHOOK_SECRET,
    env.STRIPE_PRICE_PRO_MONTHLY,
    env.STRIPE_PRICE_PRO_YEARLY,
    env.STRIPE_PRICE_ULTRA_MONTHLY,
    env.STRIPE_PRICE_ULTRA_YEARLY,
    env.STRIPE_PRICE_BUSINESS_MONTHLY,
    env.STRIPE_PRICE_BUSINESS_YEARLY,
  ], "Billing is not configured for every self-serve plan.");
  const googleDrive = configured([
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URL,
    env.GOOGLE_PICKER_API_KEY,
    env.INTEGRATION_TOKEN_ENCRYPTION_KEY,
  ], "Google Drive is not configured.");
  const googleSignIn = configured([env.GOOGLE_AUTH_CLIENT_ID], "Google sign-in is not configured.");
  const googleCalendar = configured([env.GOOGLE_CALENDAR_CLIENT_ID, env.GOOGLE_CALENDAR_CLIENT_SECRET, env.GOOGLE_CALENDAR_OAUTH_REDIRECT_URL, env.INTEGRATION_TOKEN_ENCRYPTION_KEY], "Google Calendar is not configured.");
  const clickUp = configured([
    env.CLICKUP_CLIENT_ID,
    env.CLICKUP_CLIENT_SECRET,
    env.CLICKUP_OAUTH_REDIRECT_URL,
    env.INTEGRATION_TOKEN_ENCRYPTION_KEY,
  ], "ClickUp is not configured.");
  const email = configured([env.EMAIL_API_KEY, env.EMAIL_FROM], "Transactional email is not configured.");
  const ai = {
    available: true,
    state: "available" as const,
    mode: env.AI_API_KEY ? "provider" : "local",
  };
  const office = configured([env.OFFICE_URL, env.OFFICE_JWT_SECRET], "Office editing is not configured.");
  const r2Available = Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY);
  // Supabase Storage is the built-in private fallback and its credentials are
  // already mandatory server configuration. R2 is an optional provider swap,
  // not a prerequisite for uploads.
  const objectStorage = {
    available: true,
    state: "available" as const,
    mode: r2Available ? "r2" : "supabase",
  };

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    topology: { api: "same-origin", authentication: "supabase", database: "postgres", backgroundJobs: env.BACKGROUND_JOBS_MODE },
    core: { authentication: true, database: true, realtime: true, sync: true },
    providers: { stripe, googleSignIn, googleDrive, googleCalendar, clickUp, email, ai, office, objectStorage },
  } as const;
}
