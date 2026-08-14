export const PLAN_CATALOGUE_VERSION = 4 as const;

export type PlanId = "free" | "pro" | "ultra" | "business" | "enterprise";
export type BillingInterval = "monthly" | "yearly";

export type PlanCatalogueEntry = {
  id: PlanId;
  displayName: string;
  tagline: string;
  rank: number;
  monthlyPriceCad: number | null;
  annualMonthlyPriceCad: number | null;
  billingIntervals: readonly BillingInterval[];
  stripePriceEnvironment: Partial<Record<BillingInterval, string>>;
  workspaceLimit: number | null;
  projectLimit: number | null;
  collaboratorLimit: number | null;
  storageBytes: number | null;
  storageBytesPerSeat: number | null;
  minimumPaidSeats: number;
  maxFileBytes: number | null;
  maxImageBytes: number | null;
  maxPdfBytes: number | null;
  maxOfficeBytes: number | null;
  maxVideoBytes: number | null;
  maxAudioBytes: number | null;
  maxVideoDurationSeconds: number | null;
  maxFilesPerUpload: number;
  maxConcurrentUploads: number;
  versionRetentionDays: number | null;
  recycleRetentionDays: number;
  aiMonthlyRequests: number | null;
  aiMonthlyRequestsPerSeat: number | null;
  aiMonthlyTokens: number | null;
  aiFileIngestion: boolean;
  aiImageGeneration: boolean;
  aiModelLabel: string;
  aiContextLabel: string;
  guestReview: boolean;
  advancedSharing: boolean;
  publicPortal: boolean;
  templateAllowance: "community" | "private" | "workspace" | "enterprise";
  integrationAllowance: "basic" | "standard" | "advanced" | "business" | "enterprise";
  apiPlatform: boolean;
  brandedExports: boolean;
  enterpriseControls: boolean;
  exportResolution: "1080p" | "1440p" | "4k";
  downgradeBehaviour: "enforce_after_period" | "contact_support";
  gracePeriodDays: number;
  featureFlags: readonly string[];
};

const MB = 1024 * 1024;
const GB = 1024 * MB;

// Commercial values live here and nowhere else. Change a plan once in this
// catalogue, then run the catalogue migration/synchronisation tests before
// deployment. `null` means unlimited or contract-defined, never zero.
export const PLAN_CATALOGUE: Readonly<Record<PlanId, PlanCatalogueEntry>> = Object.freeze({
  free: {
    id: "free", displayName: "Free", tagline: "For getting started", rank: 0,
    monthlyPriceCad: 0, annualMonthlyPriceCad: 0, billingIntervals: [], stripePriceEnvironment: {},
    workspaceLimit: 1, projectLimit: 10, collaboratorLimit: 3,
    storageBytes: 256 * MB, storageBytesPerSeat: null, minimumPaidSeats: 0, maxFileBytes: 25 * MB, maxImageBytes: 10 * MB,
    maxPdfBytes: 10 * MB, maxOfficeBytes: 10 * MB, maxVideoBytes: 25 * MB,
    maxAudioBytes: 15 * MB, maxVideoDurationSeconds: 120, maxFilesPerUpload: 5,
    maxConcurrentUploads: 2, versionRetentionDays: 30, recycleRetentionDays: 7, aiMonthlyRequests: 20, aiMonthlyRequestsPerSeat: null,
    aiMonthlyTokens: 250_000, aiFileIngestion: false, aiImageGeneration: false,
    aiModelLabel: "Valentara AI Lite", aiContextLabel: "32K context",
    guestReview: false, advancedSharing: false,
    publicPortal: false, templateAllowance: "community", integrationAllowance: "basic",
    enterpriseControls: false, apiPlatform: false, brandedExports: false, exportResolution: "1080p",
    downgradeBehaviour: "enforce_after_period", gracePeriodDays: 3,
    featureFlags: ["general_uploads", "realtime_collaboration", "basic_sharing"],
  },
  pro: {
    id: "pro", displayName: "Pro", tagline: "For power users and small teams", rank: 1,
    monthlyPriceCad: 14, annualMonthlyPriceCad: 10, billingIntervals: ["monthly", "yearly"],
    stripePriceEnvironment: { monthly: "STRIPE_PRICE_PRO_MONTHLY", yearly: "STRIPE_PRICE_PRO_YEARLY" },
    workspaceLimit: 3, projectLimit: 50, collaboratorLimit: 15,
    storageBytes: 2.5 * GB, storageBytesPerSeat: null, minimumPaidSeats: 1, maxFileBytes: 200 * MB, maxImageBytes: 100 * MB,
    maxPdfBytes: 50 * MB, maxOfficeBytes: 50 * MB, maxVideoBytes: 200 * MB,
    maxAudioBytes: 75 * MB, maxVideoDurationSeconds: 900, maxFilesPerUpload: 15,
    maxConcurrentUploads: 6, versionRetentionDays: 90, recycleRetentionDays: 30, aiMonthlyRequests: 100, aiMonthlyRequestsPerSeat: null,
    aiMonthlyTokens: 2_000_000, aiFileIngestion: true, aiImageGeneration: true,
    aiModelLabel: "Valentara AI Pro", aiContextLabel: "128K context",
    guestReview: true, advancedSharing: true,
    publicPortal: false, templateAllowance: "private", integrationAllowance: "standard",
    enterpriseControls: false, apiPlatform: false, brandedExports: false, exportResolution: "1440p",
    downgradeBehaviour: "enforce_after_period", gracePeriodDays: 7,
    featureFlags: ["general_uploads", "ai_file_ingestion", "guest_review", "advanced_sharing", "private_templates"],
  },
  ultra: {
    id: "ultra", displayName: "Ultra", tagline: "For professionals and larger teams", rank: 2,
    monthlyPriceCad: 32, annualMonthlyPriceCad: 24, billingIntervals: ["monthly", "yearly"],
    stripePriceEnvironment: { monthly: "STRIPE_PRICE_ULTRA_MONTHLY", yearly: "STRIPE_PRICE_ULTRA_YEARLY" },
    workspaceLimit: 10, projectLimit: null, collaboratorLimit: null,
    storageBytes: 15 * GB, storageBytesPerSeat: null, minimumPaidSeats: 1, maxFileBytes: 750 * MB, maxImageBytes: 500 * MB,
    maxPdfBytes: 150 * MB, maxOfficeBytes: 150 * MB, maxVideoBytes: 750 * MB,
    maxAudioBytes: 250 * MB, maxVideoDurationSeconds: 3600, maxFilesPerUpload: 30,
    maxConcurrentUploads: 12, versionRetentionDays: null, recycleRetentionDays: 90, aiMonthlyRequests: 400, aiMonthlyRequestsPerSeat: null,
    aiMonthlyTokens: 10_000_000, aiFileIngestion: true, aiImageGeneration: true,
    aiModelLabel: "Valentara AI Ultra", aiContextLabel: "256K context",
    guestReview: true, advancedSharing: true,
    publicPortal: true, templateAllowance: "workspace", integrationAllowance: "advanced",
    enterpriseControls: false, apiPlatform: false, brandedExports: false, exportResolution: "4k",
    downgradeBehaviour: "enforce_after_period", gracePeriodDays: 14,
    featureFlags: ["general_uploads", "ai_file_ingestion", "guest_review", "advanced_sharing", "public_portal"],
  },
  business: {
    id: "business", displayName: "Business", tagline: "For organizations that need governed collaboration", rank: 3,
    monthlyPriceCad: 36, annualMonthlyPriceCad: 29, billingIntervals: ["monthly", "yearly"],
    stripePriceEnvironment: { monthly: "STRIPE_PRICE_BUSINESS_MONTHLY", yearly: "STRIPE_PRICE_BUSINESS_YEARLY" },
    workspaceLimit: null, projectLimit: null, collaboratorLimit: null,
    storageBytes: null, storageBytesPerSeat: 50 * GB, minimumPaidSeats: 2, maxFileBytes: 2 * GB, maxImageBytes: 1 * GB,
    maxPdfBytes: 500 * MB, maxOfficeBytes: 500 * MB, maxVideoBytes: 2 * GB,
    maxAudioBytes: 500 * MB, maxVideoDurationSeconds: null, maxFilesPerUpload: 50,
    maxConcurrentUploads: 20, versionRetentionDays: null, recycleRetentionDays: 180,
    aiMonthlyRequests: null, aiMonthlyRequestsPerSeat: 1000, aiMonthlyTokens: 50_000_000,
    aiFileIngestion: true, aiImageGeneration: true, aiModelLabel: "Valentara AI Business",
    aiContextLabel: "512K context", guestReview: true, advancedSharing: true,
    publicPortal: true, templateAllowance: "workspace", integrationAllowance: "business",
    enterpriseControls: false, apiPlatform: true, brandedExports: true, exportResolution: "4k",
    downgradeBehaviour: "enforce_after_period", gracePeriodDays: 14,
    featureFlags: ["general_uploads", "ai_file_ingestion", "guest_review", "advanced_sharing", "public_portal", "api_platform", "branded_exports"],
  },
  enterprise: {
    id: "enterprise", displayName: "Enterprise", tagline: "Contract-defined controls and capacity", rank: 4,
    monthlyPriceCad: null, annualMonthlyPriceCad: null, billingIntervals: [], stripePriceEnvironment: {},
    workspaceLimit: null, projectLimit: null, collaboratorLimit: null,
    storageBytes: null, storageBytesPerSeat: null, minimumPaidSeats: 1, maxFileBytes: null, maxImageBytes: null, maxPdfBytes: null,
    maxOfficeBytes: null, maxVideoBytes: null, maxAudioBytes: null,
    maxVideoDurationSeconds: null, maxFilesPerUpload: 50, maxConcurrentUploads: 30,
    versionRetentionDays: null, recycleRetentionDays: 365, aiMonthlyRequests: null, aiMonthlyRequestsPerSeat: null, aiMonthlyTokens: null,
    aiFileIngestion: true, aiImageGeneration: true, aiModelLabel: "Valentara AI Enterprise",
    aiContextLabel: "Contract defined", guestReview: true, advancedSharing: true,
    publicPortal: true, templateAllowance: "enterprise",
    integrationAllowance: "enterprise", enterpriseControls: true, apiPlatform: true, brandedExports: true, exportResolution: "4k",
    downgradeBehaviour: "contact_support", gracePeriodDays: 30,
    featureFlags: ["general_uploads", "ai_file_ingestion", "guest_review", "advanced_sharing", "public_portal", "enterprise_controls"],
  },
});

export function getPlan(planId: string | null | undefined): PlanCatalogueEntry {
  return PLAN_CATALOGUE[(planId || "free") as PlanId] || PLAN_CATALOGUE.free;
}

export function limitLabel(value: number | null, unit = ""): string {
  return value == null ? "Unlimited" : `${value.toLocaleString()}${unit}`;
}

export function planEntitlements(planId: string | null | undefined): Record<string, number | boolean | string> {
  const plan = getPlan(planId);
  const numeric = (value: number | null) => value ?? 0;
  return {
    catalogue_version: PLAN_CATALOGUE_VERSION,
    workspace_limit: numeric(plan.workspaceLimit), project_limit: numeric(plan.projectLimit),
    collaborator_limit: numeric(plan.collaboratorLimit), storage_bytes: numeric(plan.storageBytes),
    storage_bytes_per_seat: numeric(plan.storageBytesPerSeat), minimum_paid_seats: plan.minimumPaidSeats,
    max_file_bytes: numeric(plan.maxFileBytes), max_image_bytes: numeric(plan.maxImageBytes),
    max_pdf_bytes: numeric(plan.maxPdfBytes), max_office_bytes: numeric(plan.maxOfficeBytes),
    max_video_bytes: numeric(plan.maxVideoBytes), max_audio_bytes: numeric(plan.maxAudioBytes),
    max_video_duration_seconds: numeric(plan.maxVideoDurationSeconds), max_files_per_upload: plan.maxFilesPerUpload,
    max_concurrent_uploads: plan.maxConcurrentUploads, version_retention_days: numeric(plan.versionRetentionDays), recycle_retention_days: plan.recycleRetentionDays,
    ai_monthly_requests: numeric(plan.aiMonthlyRequests), ai_monthly_requests_per_seat: numeric(plan.aiMonthlyRequestsPerSeat), ai_monthly_tokens: numeric(plan.aiMonthlyTokens),
    ai_file_ingestion: plan.aiFileIngestion, ai_image_generation: plan.aiImageGeneration,
    guest_review: plan.guestReview, advanced_sharing: plan.advancedSharing,
    public_portal: plan.publicPortal,
    template_allowance: plan.templateAllowance, integration_allowance: plan.integrationAllowance,
    enterprise_controls: plan.enterpriseControls, api_platform: plan.apiPlatform, branded_exports: plan.brandedExports,
    watermark_branding: plan.brandedExports, export_resolution: plan.exportResolution,
    grace_period_days: plan.gracePeriodDays,
  };
}
