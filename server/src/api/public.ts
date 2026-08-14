import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { createUploadTarget, publicSubmissionKey, readObjectMetadata, readObjectPrefix } from "../storage/r2.js";

const capabilityHash = (token: string) => createHash("sha256").update(token).digest("hex");
const resumeTypes = new Set(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);
const honeypot = z.string().max(0).optional();

function resumeSignatureMatches(mimeType: string, prefix: Buffer) {
  if (mimeType === "application/pdf") return prefix.toString("ascii").startsWith("%PDF-");
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return prefix.toString("ascii").startsWith("PK");
  return mimeType === "application/msword" && prefix.toString("hex").startsWith("d0cf11e0a1b11ae1");
}

export async function publicRoutes(app: FastifyInstance) {
  app.post("/v1/public/contact", { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } }, async (request, reply) => {
    const input = z.object({
      name: z.string().trim().min(1).max(120), email: z.string().email().max(254), subject: z.string().trim().min(2).max(180),
      message: z.string().trim().min(10).max(10_000), website: honeypot,
    }).strict().parse(request.body);
    const contactRequestId = randomUUID();
    const statusToken = randomBytes(32).toString("base64url");
    await transaction(async (client) => {
      await client.query(
        `insert into public_contact_requests(id,request_id,status_token_hash,name,email,subject,message,delivery_status)
         values($1,$2,$3,$4,$5,$6,$7,'queued')`,
        [contactRequestId, request.id, capabilityHash(statusToken), input.name, input.email.toLowerCase(), input.subject, input.message],
      );
      await client.query(
        `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('email.contact','email',$1::jsonb,'queued',now(),$2)`,
        [JSON.stringify({ contactRequestId, requestId: request.id, to: env.CONTACT_EMAIL, replyTo: input.email, name: input.name, email: input.email, subject: input.subject, message: input.message, submittedAt: new Date().toISOString() }), `contact:${contactRequestId}`],
      );
    });
    return reply.status(202).send({ contactRequestId, deliveryStatus: "queued", statusToken, requestId: request.id });
  });

  app.get("/v1/public/contact/:contactRequestId", { config: { rateLimit: { max: 60, timeWindow: "1 hour" } } }, async (request) => {
    const contactRequestId = z.string().uuid().parse((request.params as Record<string, string>).contactRequestId);
    const token = z.string().min(32).max(200).parse(request.headers["x-contact-token"]);
    const result = await query<{ delivery_status: string; sent_at: string | null; last_error_code: string | null; updated_at: string }>(
      `select delivery_status,sent_at,last_error_code,updated_at from public_contact_requests where id=$1 and status_token_hash=$2`,
      [contactRequestId, capabilityHash(token)],
    );
    if (!result.rows[0]) throw new ApiError(404, "CONTACT_REQUEST_NOT_FOUND", "This contact request is unavailable.");
    return { contactRequestId, deliveryStatus: result.rows[0].delivery_status, sentAt: result.rows[0].sent_at, errorCode: result.rows[0].last_error_code, updatedAt: result.rows[0].updated_at };
  });

  app.post("/v1/public/contact/:contactRequestId/retry", { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } }, async (request, reply) => {
    const contactRequestId = z.string().uuid().parse((request.params as Record<string, string>).contactRequestId);
    const token = z.string().min(32).max(200).parse(request.headers["x-contact-token"]);
    const body = z.object({ website: honeypot }).strict().parse(request.body || {});
    void body;
    const next = await transaction(async (client) => {
      const contact = await client.query<{ request_id: string; name: string; email: string; subject: string; message: string; retry_count: number }>(
        `select request_id,name,email,subject,message,retry_count from public_contact_requests
         where id=$1 and status_token_hash=$2 and delivery_status='failed' for update`, [contactRequestId, capabilityHash(token)],
      );
      if (!contact.rows[0]) throw new ApiError(409, "CONTACT_RETRY_UNAVAILABLE", "This message is not currently available for retry.");
      const attempt = Number(contact.rows[0].retry_count) + 1;
      await client.query(`update public_contact_requests set delivery_status='queued',last_error_code=null,retry_count=$2,updated_at=now() where id=$1`, [contactRequestId, attempt]);
      await client.query(
        `insert into jobs(type,queue_name,payload,status,run_after,idempotency_key) values('email.contact','email',$1::jsonb,'queued',now(),$2)`,
        [JSON.stringify({ contactRequestId, requestId: request.id, to: env.CONTACT_EMAIL, replyTo: contact.rows[0].email, ...contact.rows[0] }), `contact:${contactRequestId}:retry:${attempt}`],
      );
      return attempt;
    });
    return reply.status(202).send({ contactRequestId, deliveryStatus: "queued", retryCount: next });
  });

  app.post("/v1/public/careers/uploads/initiate", { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } }, async (request, reply) => {
    const input = z.object({ originalName: z.string().trim().min(1).max(255), mimeType: z.string().max(255), sizeBytes: z.number().int().positive().max(10 * 1024 * 1024), website: honeypot }).strict().parse(request.body);
    if (!resumeTypes.has(input.mimeType)) throw new ApiError(415, "RESUME_TYPE_NOT_ALLOWED", "Upload a PDF, DOC, or DOCX resume.");
    const uploadId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const objectKey = publicSubmissionKey("career_resume", uploadId, input.originalName);
    await query(
      `insert into public_upload_sessions(id,purpose,object_key,original_name,mime_type,expected_size,token_hash,state,expires_at)
       values($1,'career_resume',$2,$3,$4,$5,$6,'pending',now()+interval '15 minutes')`,
      [uploadId, objectKey, input.originalName, input.mimeType, input.sizeBytes, capabilityHash(token)],
    );
    return reply.status(201).send({ uploadId, uploadToken: token, ...(await createUploadTarget(objectKey, input.mimeType, input.sizeBytes)), expiresIn: 600 });
  });

  app.post("/v1/public/careers/uploads/:uploadId/complete", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (request) => {
    const uploadId = z.string().uuid().parse((request.params as Record<string, string>).uploadId);
    const input = z.object({ uploadToken: z.string().min(32).max(200) }).strict().parse(request.body);
    return transaction(async (client) => {
      const result = await client.query<{ object_key: string; mime_type: string; expected_size: string; state: string }>(
        `select object_key,mime_type,expected_size,state from public_upload_sessions where id=$1 and token_hash=$2 and expires_at>now() for update`,
        [uploadId, capabilityHash(input.uploadToken)],
      );
      const upload = result.rows[0];
      if (!upload) throw new ApiError(404, "UPLOAD_NOT_FOUND", "This resume upload is unavailable or expired.");
      if (upload.state === "completed") return { completed: true, duplicate: true };
      if (upload.state !== "pending") throw new ApiError(409, "UPLOAD_STATE_INVALID", "This resume upload cannot be completed.");
      const [metadata, prefix] = await Promise.all([readObjectMetadata(upload.object_key), readObjectPrefix(upload.object_key)]);
      if (Number(metadata.ContentLength) !== Number(upload.expected_size)) throw new ApiError(409, "UPLOAD_SIZE_MISMATCH", "The uploaded resume size did not match the request.");
      if (metadata.ContentType !== upload.mime_type || !resumeSignatureMatches(upload.mime_type, prefix)) throw new ApiError(409, "UPLOAD_TYPE_MISMATCH", "The uploaded resume content did not match its declared file type.");
      await client.query(`update public_upload_sessions set state='completed',completed_at=now(),updated_at=now() where id=$1`, [uploadId]);
      return { completed: true, duplicate: false };
    });
  });

  app.post("/v1/public/careers/apply", { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } }, async (request, reply) => {
    const input = z.object({
      name: z.string().trim().min(1).max(120), email: z.string().email().max(254), phone: z.string().trim().max(60),
      linkedin: z.string().url().max(500).or(z.literal("")), portfolio: z.string().url().max(500).or(z.literal("")),
      why: z.string().trim().min(20).max(10_000), uploadId: z.string().uuid().optional(), uploadToken: z.string().min(32).max(200).optional(), website: honeypot,
    }).strict().refine((value) => Boolean(value.uploadId) === Boolean(value.uploadToken), { message: "Resume upload ID and token must be provided together." }).parse(request.body);
    await transaction(async (client) => {
      let resumeObjectKey: string | null = null;
      if (input.uploadId && input.uploadToken) {
        const upload = await client.query<{ object_key: string }>(
          `select object_key from public_upload_sessions where id=$1 and token_hash=$2 and state='completed' and consumed_at is null for update`,
          [input.uploadId, capabilityHash(input.uploadToken)],
        );
        if (!upload.rows[0]) throw new ApiError(409, "RESUME_UNAVAILABLE", "The completed resume upload is unavailable or was already submitted.");
        resumeObjectKey = upload.rows[0].object_key;
        await client.query(`update public_upload_sessions set consumed_at=now(),updated_at=now() where id=$1`, [input.uploadId]);
      }
      await client.query(`insert into jobs(type,payload,status,run_after) values('email.career',$1::jsonb,'queued',now())`, [JSON.stringify({
        to: env.CAREERS_EMAIL, replyTo: input.email, name: input.name, email: input.email, phone: input.phone, linkedin: input.linkedin,
        portfolio: input.portfolio, why: input.why, resumeObjectKey,
      })]);
      if (input.uploadId) await client.query(`insert into jobs(type,payload,status,run_after) values('public_upload.delete',$1::jsonb,'queued',now()+interval '30 days')`, [JSON.stringify({ uploadId: input.uploadId })]);
    });
    return reply.status(202).send({ accepted: true });
  });
}
