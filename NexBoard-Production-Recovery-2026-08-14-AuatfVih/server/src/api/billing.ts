import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";
import { cancelSubscription, createCheckout, createPortal, processStripeWebhook, subscriptionInfo, updateBusinessSeatQuantity, validateConfiguredPrices } from "../billing/stripe.js";
import { businessSeatOverview } from "../billing/seats.js";
import { protectedCapabilityDiagnostics } from "../capabilities.js";

export async function billingRoutes(app: FastifyInstance) {
  app.post("/v1/webhooks/stripe", { config: { rawBody: true, rateLimit: false } }, async (request) => processStripeWebhook(Buffer.isBuffer(request.rawBody) ? request.rawBody : Buffer.from(request.rawBody || ""), request.headers["stripe-signature"] as string | undefined));

  app.register(async (protectedRoutes) => {
    protectedRoutes.addHook("preHandler", authenticate);
    protectedRoutes.post("/v1/billing/checkout", async (request) => createCheckout(request.auth.userId, request.body));
    protectedRoutes.post("/v1/billing/portal", async (request) => {
      const input = z.object({ workspaceId: z.string().uuid() }).parse(request.body);
      return createPortal(request.auth.userId, input.workspaceId);
    });
    protectedRoutes.post("/v1/billing/cancel", async (request) => {
      const input = z.object({ workspaceId: z.string().uuid() }).parse(request.body);
      return cancelSubscription(request.auth.userId, input.workspaceId);
    });
    protectedRoutes.get("/v1/billing/subscription", async (request) => subscriptionInfo(request.auth.userId, z.string().uuid().parse((request.query as Record<string, string>).workspaceId)));
    protectedRoutes.get("/v1/billing/diagnostics", async (request) => {
      const workspaceId = z.string().uuid().parse((request.query as Record<string, string>).workspaceId);
      await subscriptionInfo(request.auth.userId, workspaceId);
      const stripeDiagnostic = protectedCapabilityDiagnostics().providers.stripe;
      return { stripe: { ...(stripeDiagnostic || { available: false, state: "not_configured" }), ...(stripeDiagnostic?.available ? { validation: await validateConfiguredPrices() } : {}) } };
    });
    protectedRoutes.get("/v1/billing/business-seats", async (request) => businessSeatOverview(z.string().uuid().parse((request.query as Record<string,string>).workspaceId), request.auth.userId));
    protectedRoutes.patch("/v1/billing/business-seats", async (request) => { const input = z.object({ workspaceId: z.string().uuid(), seatCount: z.number().int().min(2).max(100000) }).strict().parse(request.body); return updateBusinessSeatQuantity(request.auth.userId, input.workspaceId, input.seatCount); });
  });
}
