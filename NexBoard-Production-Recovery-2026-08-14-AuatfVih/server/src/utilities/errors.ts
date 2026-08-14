import type { FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public statusCode: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export function errorHandler(error: Error & { statusCode?: number; code?: string; validation?: unknown }, request: FastifyRequest, reply: FastifyReply) {
  const isZod = error instanceof ZodError;
  const statusCode = isZod ? 400 : Math.min(599, Math.max(400, error.statusCode || 500));
  const code = isZod ? "VALIDATION_ERROR" : error.code || (statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR");
  if (statusCode >= 500) request.log.error({ err: error, requestId: request.id }, "request failed");
  return reply.status(statusCode).send({
    error: {
      code,
      message: statusCode >= 500 && process.env.NODE_ENV === "production" ? "The request could not be completed." : error.message,
      requestId: request.id,
      details: isZod ? error.flatten() : error instanceof ApiError ? error.details : undefined,
    },
  });
}
