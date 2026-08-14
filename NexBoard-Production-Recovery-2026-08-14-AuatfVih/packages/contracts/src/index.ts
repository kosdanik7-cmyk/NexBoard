import { z } from "zod";

export * from "./plans.js";

export const uuidSchema = z.string().uuid();

export const operationTypeSchema = z.enum([
  "object.create", "object.update", "object.move", "object.resize", "object.rotate",
  "object.delete", "object.restore", "object.reorder", "object.group", "object.ungroup", "object.group.translate",
  "object.lock", "object.unlock", "project.settings.update",
  "comment.create", "comment.update", "comment.delete",
]);

export const canvasObjectTypeSchema = z.enum([
  "sticky", "textbox", "doc", "sheet", "checklist", "image", "video", "widget", "timeline", "graph", "code",
  "task", "voicenote", "audio", "file", "pdf", "office", "presentation", "codepreview", "group", "drawing", "shape",
]);

const coordinateSchema = z.number().finite().min(-10_000_000).max(10_000_000);
const dimensionSchema = z.number().finite().min(1).max(1_000_000);
const rotationSchema = z.number().finite().min(-360_000).max(360_000);
const zIndexSchema = z.number().int().min(-1_000_000).max(1_000_000);
const objectIdSchema = z.string().min(1).max(200);
const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);
const SERVER_MANAGED_KEYS = new Set(["project_id", "projectId", "owner_id", "ownerId", "deleted_at", "deletedAt", "purge_after", "purgeAfter", "object_version", "objectVersion", "updated_by", "updatedBy"]);

function inspectJson(value: unknown, context: z.RefinementCtx, restrictRootServerFields = true) {
  let nodes = 0;
  const visit = (child: unknown, depth: number, path: Array<string | number>) => {
    nodes += 1;
    if (depth > 12) context.addIssue({ code: z.ZodIssueCode.custom, path, message: "Operation payload nesting exceeds 12 levels." });
    if (nodes > 20_000) context.addIssue({ code: z.ZodIssueCode.custom, path, message: "Operation payload is too complex." });
    if (typeof child === "number" && !Number.isFinite(child)) context.addIssue({ code: z.ZodIssueCode.custom, path, message: "Operation payload numbers must be finite." });
    if (typeof child === "string" && child.length > 200_000) context.addIssue({ code: z.ZodIssueCode.custom, path, message: "Operation payload contains an oversized string." });
    if (Array.isArray(child)) child.forEach((item, index) => visit(item, depth + 1, [...path, index]));
    else if (child && typeof child === "object") for (const [key, nested] of Object.entries(child as Record<string, unknown>)) {
      const propertyPath = [...path, key];
      if (UNSAFE_KEYS.has(key)) context.addIssue({ code: z.ZodIssueCode.custom, path: propertyPath, message: `Property ${key} is unsafe.` });
      if (restrictRootServerFields && depth === 0 && SERVER_MANAGED_KEYS.has(key)) context.addIssue({ code: z.ZodIssueCode.custom, path: propertyPath, message: `Property ${key} is server-managed.` });
      visit(nested, depth + 1, propertyPath);
    }
  };
  visit(value, 0, []);
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > 256 * 1024) context.addIssue({ code: z.ZodIssueCode.custom, message: "Operation payload exceeds 256 KiB." });
}

const guardedRecordSchema = z.record(z.unknown()).superRefine(inspectJson);
const canvasObjectSchema = z.object({
  id: objectIdSchema.optional(), type: canvasObjectTypeSchema,
  x: coordinateSchema.optional(), y: coordinateSchema.optional(), w: dimensionSchema.optional(), h: dimensionSchema.optional(),
  width: dimensionSchema.optional(), height: dimensionSchema.optional(), rotation: rotationSchema.optional(), zIndex: zIndexSchema.optional(),
  parentId: objectIdSchema.nullable().optional(), locked: z.boolean().optional(), hidden: z.boolean().optional(),
}).passthrough().superRefine((value, context) => {
  inspectJson(value, context);
  // Drawings store their geometry as absolute points and pins use canvasX/Y.
  // Every other canvas object must have an explicit position.
  if (value.type !== 'drawing' && (value.x == null || value.y == null)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Positioned canvas objects require finite x and y coordinates.' });
  }
});

const operationEnvelope = {
  operationId: uuidSchema,
  projectId: uuidSchema,
  clientId: z.string().min(1).max(160),
  clientSequence: z.number().int().nonnegative(),
  baseRevision: z.number().int().nonnegative(),
  localTimestamp: z.string().datetime(),
};

const objectOperation = (operationType: z.infer<typeof operationTypeSchema>, payload: z.ZodTypeAny) => z.object({
  ...operationEnvelope, operationType: z.literal(operationType), objectId: objectIdSchema, payload,
}).strict();

const commentOperation = (operationType: z.infer<typeof operationTypeSchema>, payload: z.ZodTypeAny) => z.object({
  ...operationEnvelope, operationType: z.literal(operationType), objectId: uuidSchema, payload,
}).strict();

const atLeastOne = (value: Record<string, unknown>, context: z.RefinementCtx) => {
  if (!Object.keys(value).length) context.addIssue({ code: z.ZodIssueCode.custom, message: "At least one changed value is required." });
};

export const canvasOperationSchema = z.discriminatedUnion("operationType", [
  objectOperation("object.create", z.object({ object: canvasObjectSchema }).strict()),
  objectOperation("object.update", z.object({ patch: guardedRecordSchema.default({}), remove: z.array(z.string().min(1).max(200).refine((key) => !UNSAFE_KEYS.has(key) && !SERVER_MANAGED_KEYS.has(key), "This property cannot be removed.")).max(100).default([]) }).strict().superRefine((value, context) => { if (!Object.keys(value.patch).length && !value.remove.length) context.addIssue({ code: z.ZodIssueCode.custom, message: "An update must change or remove at least one property." }); })),
  objectOperation("object.move", z.object({ x: coordinateSchema.optional(), y: coordinateSchema.optional() }).strict().superRefine(atLeastOne)),
  objectOperation("object.resize", z.object({ w: dimensionSchema.optional(), h: dimensionSchema.optional(), width: dimensionSchema.optional(), height: dimensionSchema.optional() }).strict().superRefine(atLeastOne)),
  objectOperation("object.rotate", z.object({ rotation: rotationSchema }).strict()),
  objectOperation("object.delete", z.object({}).strict()),
  objectOperation("object.restore", z.object({ object: canvasObjectSchema }).strict()),
  objectOperation("object.reorder", z.object({ zIndex: zIndexSchema }).strict()),
  objectOperation("object.group", z.object({ childIds: z.array(objectIdSchema).min(1).max(1000) }).strict()),
  objectOperation("object.ungroup", z.object({ childIds: z.array(objectIdSchema).max(1000).optional() }).strict()),
  objectOperation("object.group.translate", z.object({
    childIds: z.array(objectIdSchema).min(1).max(1000),
    dx: coordinateSchema,
    dy: coordinateSchema,
  }).strict().superRefine((value, context) => {
    if (value.dx === 0 && value.dy === 0) context.addIssue({ code: z.ZodIssueCode.custom, message: "A group translation must move at least one axis." });
  })),
  objectOperation("object.lock", z.object({ locked: z.literal(true).optional() }).strict()),
  objectOperation("object.unlock", z.object({ locked: z.literal(false).optional() }).strict()),
  z.object({ ...operationEnvelope, operationType: z.literal("project.settings.update"), objectId: z.null().optional(), payload: guardedRecordSchema }).strict(),
  commentOperation("comment.create", z.object({ objectId: objectIdSchema.nullable().optional(), body: z.string().min(1).max(10_000), position: guardedRecordSchema.optional() }).strict()),
  commentOperation("comment.update", z.object({ body: z.string().min(1).max(10_000).optional(), resolved: z.boolean().optional() }).strict().superRefine(atLeastOne)),
  commentOperation("comment.delete", z.object({}).strict()),
]);

export const operationBatchSchema = z.object({
  operations: z.array(canvasOperationSchema).min(1).max(250),
}).strict().superRefine((value, context) => {
  const ids = new Set<string>();
  const sequences = new Set<string>();
  value.operations.forEach((operation, index) => {
    if (ids.has(operation.operationId)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["operations", index, "operationId"], message: "Operation IDs must be unique within a batch." });
    ids.add(operation.operationId);
    const sequence = `${operation.clientId}:${operation.clientSequence}`;
    if (sequences.has(sequence)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["operations", index, "clientSequence"], message: "Client sequences must be unique within a batch." });
    sequences.add(sequence);
  });
});

export const operationBatchEnvelopeSchema = z.object({
  operations: z.array(z.unknown()).min(1).max(250),
}).strict();

export const operationRejectionSchema = z.object({
  code: z.string().min(1).max(120),
  message: z.string().min(1).max(1_000),
  path: z.array(z.union([z.string(), z.number().int().nonnegative()])).max(32).optional(),
  details: z.unknown().optional(),
});

export const operationAcknowledgementSchema = z.object({
  operationId: uuidSchema,
  status: z.enum(["applied", "duplicate", "conflict", "rejected", "dependency_rejected", "no_op"]),
  resultRevision: z.number().int().nonnegative(),
  conflict: z.record(z.unknown()).optional(),
  rejection: operationRejectionSchema.optional(),
});

export const operationBatchResponseSchema = z.object({
  projectId: uuidSchema,
  revision: z.number().int().nonnegative(),
  acknowledgements: z.array(operationAcknowledgementSchema),
  remoteOperations: z.array(z.record(z.unknown())).default([]),
});

export const uploadInitiateSchema = z.object({
  workspaceId: uuidSchema,
  projectId: uuidSchema.optional(),
  originalName: z.string().min(1).max(512),
  mimeType: z.string().min(1).max(255),
  sizeBytes: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  purpose: z.enum(["ai_board_capture"]).optional(),
});

export const uploadCompleteSchema = z.object({
  etag: z.string().max(255).optional(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
});

export const checkoutSchema = z.object({
  workspaceId: uuidSchema,
  planId: z.enum(["pro", "ultra", "business"]),
  interval: z.enum(["monthly", "yearly"]),
  seatCount: z.number().int().min(1).max(500).default(1),
  operationId: uuidSchema,
}).superRefine((value, context) => {
  if (value.planId === "business" && value.seatCount < 2) context.addIssue({ code: z.ZodIssueCode.custom, path: ["seatCount"], message: "Business requires at least two paid seats." });
  if (value.planId !== "business" && value.seatCount !== 1) context.addIssue({ code: z.ZodIssueCode.custom, path: ["seatCount"], message: "Seat quantity is only configurable for Business." });
});

export const entitlementKeys = [
  "storage_bytes", "max_file_bytes", "max_image_bytes", "max_pdf_bytes",
  "max_video_bytes", "max_audio_bytes", "max_video_duration_seconds",
  "max_concurrent_uploads", "project_limit", "collaborator_limit",
  "workspace_limit", "version_retention_days", "ai_image_generation", "ai_monthly_requests",
  "recycle_retention_days",
  "ai_monthly_tokens", "ai_file_ingestion", "guest_review", "advanced_sharing",
  "public_portal", "template_allowance", "integration_allowance",
  "export_resolution", "realtime_collaboration",
] as const;

export type CanvasOperation = z.infer<typeof canvasOperationSchema>;
export type OperationBatch = z.infer<typeof operationBatchSchema>;
export type UploadInitiate = z.infer<typeof uploadInitiateSchema>;
export type CheckoutRequest = z.infer<typeof checkoutSchema>;

export type ApiError = {
  error: { code: string; message: string; requestId: string; details?: unknown };
};
