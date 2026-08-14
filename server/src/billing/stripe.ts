import Stripe from "stripe";
import { checkoutSchema, getPlan } from "@nexboard/contracts";
import { env, requireConfigured } from "../config.js";
import { query, transaction } from "../database/pool.js";
import { ApiError } from "../utilities/errors.js";
import { writeAudit } from "../utilities/audit.js";
import { checkoutIdempotencyKey } from "./policy.js";

let stripeClient: Stripe | null = null;
const resolvedPriceIds = new Map<string, string>();
let priceValidationCache: { expiresAt: number; result: Record<string, unknown> } | null = null;
export function stripe() {
  if (!stripeClient) stripeClient = new Stripe(requireConfigured("STRIPE_SECRET_KEY", env.STRIPE_SECRET_KEY) as string, { typescript: true });
  return stripeClient;
}

export async function configuredPrice(planId: "pro" | "ultra" | "business", interval: "monthly" | "yearly") {
  const key = `STRIPE_PRICE_${planId.toUpperCase()}_${interval.toUpperCase()}` as keyof typeof env;
  const configured = requireConfigured(key, env[key]) as string;
  if (configured.startsWith("price_")) return configured;
  if (!configured.startsWith("prod_")) throw new ApiError(503, "STRIPE_PRICE_INVALID", `${String(key)} must be a Stripe price or product ID.`);
  const cacheKey = `${configured}:${interval}`;
  const cached = resolvedPriceIds.get(cacheKey);
  if (cached) return cached;
  const expectedInterval = interval === "monthly" ? "month" : "year";
  const prices = await stripe().prices.list({ product: configured, active: true, type: "recurring", limit: 100 });
  const matching = prices.data.filter((price) => price.recurring?.interval === expectedInterval);
  const resolved = matching[0];
  if (matching.length !== 1 || !resolved) {
    throw new ApiError(503, "STRIPE_PRICE_UNRESOLVED", `${String(key)} must have exactly one active ${expectedInterval} recurring price.`);
  }
  resolvedPriceIds.set(cacheKey, resolved.id);
  return resolved.id;
}

export async function validateConfiguredPrices() {
  if (priceValidationCache && priceValidationCache.expiresAt > Date.now()) return priceValidationCache.result;
  const definitions = (["pro", "ultra", "business"] as const).flatMap((planId) => (["monthly", "yearly"] as const).map((interval) => ({ planId, interval })));
  const secretLiveMode = String(env.STRIPE_SECRET_KEY || "").startsWith("sk_live_");
  const checks: Array<Record<string, unknown> & { valid: boolean }> = [];
  for (const definition of definitions) {
    const plan = getPlan(definition.planId);
    const expectedAmount = definition.interval === "monthly" ? Number(plan.monthlyPriceCad) * 100 : Number(plan.annualMonthlyPriceCad) * 12 * 100;
    try {
      const price = await stripe().prices.retrieve(await configuredPrice(definition.planId, definition.interval));
      const expectedInterval = definition.interval === "monthly" ? "month" : "year";
      const validity = { active: price.active, recurring: price.type === "recurring", currency: price.currency.toLowerCase() === "cad", billingInterval: price.recurring?.interval === expectedInterval, amount: price.unit_amount === expectedAmount, mode: price.livemode === secretLiveMode };
      checks.push({ planId: definition.planId, interval: definition.interval, valid: Object.values(validity).every(Boolean), checks: validity });
    } catch (error) {
      checks.push({ planId: definition.planId, interval: definition.interval, valid: false, errorCode: error && typeof error === "object" && "code" in error ? String(error.code) : "STRIPE_PRICE_VALIDATION_FAILED" });
    }
  }
  const result = { available: checks.every((check) => check.valid), mode: secretLiveMode ? "live" : "test", checkedAt: new Date().toISOString(), prices: checks };
  priceValidationCache = { expiresAt: Date.now() + 5 * 60_000, result };
  return result;
}

async function billingContext(userId: string, workspaceId: string) {
  const result = await query<{ email: string; full_name: string; role: string; customer_id: string | null; subscription_id: string | null; status: string | null }>(
    `select p.email,p.full_name,wm.role,bc.stripe_customer_id customer_id,s.stripe_subscription_id subscription_id,s.status
     from workspace_members wm join profiles p on p.id=wm.user_id
     left join billing_customers bc on bc.workspace_id=wm.workspace_id
     left join subscriptions s on s.workspace_id=wm.workspace_id and s.status in ('active','trialing','past_due')
     where wm.workspace_id=$1 and wm.user_id=$2 and wm.status='active'`, [workspaceId, userId],
  );
  const context = result.rows[0];
  if (!context || !["owner", "admin"].includes(context.role)) throw new ApiError(403, "BILLING_PERMISSION_DENIED", "Workspace owner or admin access is required.");
  return context;
}

export async function createCheckout(userId: string, raw: unknown) {
  const input = checkoutSchema.parse(raw);
  const context = await billingContext(userId, input.workspaceId);
  if (context.subscription_id && ["active", "trialing", "past_due"].includes(context.status || "")) {
    throw new ApiError(409, "SUBSCRIPTION_EXISTS", "This workspace already has an active subscription. Use the billing portal to change it.");
  }
  let customerId = context.customer_id;
  if (!customerId) {
    const customer = await stripe().customers.create(
      { email: context.email, name: context.full_name || undefined, metadata: { nexboard_user_id: userId, nexboard_workspace_id: input.workspaceId } },
      { idempotencyKey: `customer:${input.workspaceId}` },
    );
    customerId = customer.id;
    await query(
      `insert into billing_customers(workspace_id,user_id,stripe_customer_id) values($1,$2,$3)
       on conflict(workspace_id) do update set stripe_customer_id=excluded.stripe_customer_id,updated_at=now()`, [input.workspaceId, userId, customerId],
    );
  }
  // A caller reuses operationId only when retrying the same checkout attempt.
  // Starting a later checkout gets a fresh operationId and therefore cannot be
  // trapped behind an old, expired Stripe Checkout Session.
  const idempotencyKey = checkoutIdempotencyKey(input.workspaceId, input.operationId);
  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = { price: await configuredPrice(input.planId, input.interval), quantity: input.planId === "business" ? input.seatCount : 1 };
  if (input.planId === "business") lineItem.adjustable_quantity = { enabled: true, minimum: 2, maximum: 500 };
  const session = await stripe().checkout.sessions.create({
    mode: "subscription", customer: customerId, line_items: [lineItem],
    success_url: `${env.APP_URL}/Profile?tab=billing&checkout=success`, cancel_url: `${env.APP_URL}/pricing?checkout=cancelled`,
    allow_promotion_codes: true,
    subscription_data: { metadata: { nexboard_user_id: userId, nexboard_workspace_id: input.workspaceId, nexboard_plan_id: input.planId, nexboard_seat_count: String(input.seatCount) } },
    metadata: { nexboard_user_id: userId, nexboard_workspace_id: input.workspaceId, nexboard_plan_id: input.planId, nexboard_seat_count: String(input.seatCount) },
  }, { idempotencyKey });
  return { url: session.url };
}

export async function createPortal(userId: string, workspaceId: string) {
  const context = await billingContext(userId, workspaceId);
  if (!context.customer_id) throw new ApiError(404, "BILLING_CUSTOMER_NOT_FOUND", "No billing customer exists for this workspace.");
  const session = await stripe().billingPortal.sessions.create({ customer: context.customer_id, return_url: `${env.APP_URL}/Profile?tab=billing` });
  return { url: session.url };
}

export async function cancelSubscription(userId: string, workspaceId: string) {
  const context = await billingContext(userId, workspaceId);
  if (!context.subscription_id) throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "No subscription exists for this workspace.");
  const subscription = await stripe().subscriptions.update(context.subscription_id, { cancel_at_period_end: true });
  return { status: subscription.status, cancelAtPeriodEnd: subscription.cancel_at_period_end, periodEnd: subscription.items.data[0]?.current_period_end || null };
}

export async function subscriptionInfo(userId: string, workspaceId: string) {
  await billingContext(userId, workspaceId);
  const result = await query(
    `select s.*,w.plan_id,coalesce(s.entitlements,pe.entitlements,'{}'::jsonb) entitlements
     from workspaces w left join subscriptions s on s.workspace_id=w.id left join plan_entitlements pe on pe.plan_id=w.plan_id
     where w.id=$1 order by s.updated_at desc nulls last limit 1`, [workspaceId],
  );
  return result.rows[0] || { plan_id: "free", status: "inactive", entitlements: {} };
}

export async function updateBusinessSeatQuantity(userId: string, workspaceId: string, seatCount: number) {
  const context = await billingContext(userId, workspaceId);
  if (!context.subscription_id) throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "No active subscription exists for this workspace.");
  const current = await query<{ plan_id: string; seat_count: number; assigned: string }>(`select s.plan_id,s.seat_count,(select count(*)::text from workspace_seat_assignments where workspace_id=s.workspace_id and released_at is null) assigned from subscriptions s where s.workspace_id=$1 and s.status in ('active','trialing','past_due') order by s.updated_at desc limit 1`, [workspaceId]);
  const record = current.rows[0];
  if (!record || record.plan_id !== "business") throw new ApiError(409, "BUSINESS_SUBSCRIPTION_REQUIRED", "Seat quantity applies only to the Business plan.");
  if (seatCount < 2 || seatCount < Number(record.assigned || 0)) throw new ApiError(409, "BUSINESS_SEAT_COUNT_INVALID", "Seat count must be at least two and cannot be lower than assigned editing seats.", { assigned: Number(record.assigned || 0) });
  const subscription = await stripe().subscriptions.retrieve(context.subscription_id);
  const item = subscription.items.data[0];
  if (!item) throw new ApiError(409, "SUBSCRIPTION_ITEM_MISSING", "The Business subscription item is unavailable.");
  const increasing = seatCount > Number(record.seat_count || 1);
  const updated = await stripe().subscriptions.update(subscription.id, { items: [{ id: item.id, quantity: seatCount }], proration_behavior: increasing ? "create_prorations" : "none", metadata: { ...subscription.metadata, nexboard_seat_count: String(seatCount) } });
  await query(`update subscriptions set seat_count=$2,updated_at=now() where stripe_subscription_id=$1`, [subscription.id, seatCount]);
  await writeAudit({ actorId: userId, action: "billing.business_seats_change", targetType: "workspace", targetId: workspaceId, after: { previous: Number(record.seat_count), next: seatCount, prorated: increasing } });
  return { seatCount, status: updated.status, billingPolicy: increasing ? "prorated_immediately" : "no_proration" };
}

function planFromPrice(price: Stripe.Price | null | undefined) {
  const entries: Array<[string | undefined, string]> = [
    [env.STRIPE_PRICE_PRO_MONTHLY, "pro"], [env.STRIPE_PRICE_PRO_YEARLY, "pro"],
    [env.STRIPE_PRICE_ULTRA_MONTHLY, "ultra"], [env.STRIPE_PRICE_ULTRA_YEARLY, "ultra"],
    [env.STRIPE_PRICE_BUSINESS_MONTHLY, "business"], [env.STRIPE_PRICE_BUSINESS_YEARLY, "business"],
  ];
  const productId = typeof price?.product === "string" ? price.product : price?.product?.id;
  return entries.find(([id]) => id && (id === price?.id || id === productId))?.[1] || "free";
}

export function normalizeSubscription(subscription: Stripe.Subscription) {
  const item = subscription.items.data[0];
  const planId = String(subscription.metadata.nexboard_plan_id || planFromPrice(item?.price));
  return {
    stripe_subscription_id: subscription.id,
    stripe_customer_id: String(subscription.customer),
    stripe_price_id: item?.price.id || null,
    plan_id: planId,
    status: subscription.status,
    period_start: item?.current_period_start ? new Date(item.current_period_start * 1000) : null,
    period_end: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
    trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    cancel_at_period_end: subscription.cancel_at_period_end,
    workspace_id: subscription.metadata.nexboard_workspace_id || null,
    user_id: subscription.metadata.nexboard_user_id || null,
    seat_count: Math.max(1, Number(item?.quantity || subscription.metadata.nexboard_seat_count || 1)),
  };
}

async function upsertSubscription(subscription: Stripe.Subscription, eventId: string) {
  const normalized = normalizeSubscription(subscription);
  let workspaceId = normalized.workspace_id;
  if (!workspaceId) {
    const customer = await query<{ workspace_id: string }>(`select workspace_id from billing_customers where stripe_customer_id=$1`, [normalized.stripe_customer_id]);
    workspaceId = customer.rows[0]?.workspace_id || null;
  }
  if (!workspaceId) throw new ApiError(409, "BILLING_WORKSPACE_UNRESOLVED", "The Stripe subscription is not linked to a NexBoard workspace.");
  await transaction(async (client) => {
    const plan = await client.query<{ entitlements: Record<string, unknown> }>(`select entitlements from plan_entitlements where plan_id=$1`, [normalized.plan_id]);
    await client.query(
      `insert into subscriptions(workspace_id,user_id,stripe_subscription_id,stripe_customer_id,stripe_price_id,plan_id,status,period_start,period_end,trial_end,cancel_at_period_end,entitlements,last_webhook_event_id,seat_count)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14)
       on conflict(stripe_subscription_id) do update set stripe_price_id=excluded.stripe_price_id,plan_id=excluded.plan_id,status=excluded.status,
       period_start=excluded.period_start,period_end=excluded.period_end,trial_end=excluded.trial_end,cancel_at_period_end=excluded.cancel_at_period_end,
       entitlements=excluded.entitlements,last_webhook_event_id=excluded.last_webhook_event_id,seat_count=excluded.seat_count,updated_at=now()`,
      [workspaceId, normalized.user_id, normalized.stripe_subscription_id, normalized.stripe_customer_id, normalized.stripe_price_id,
        normalized.plan_id, normalized.status, normalized.period_start, normalized.period_end, normalized.trial_end,
        normalized.cancel_at_period_end, JSON.stringify(plan.rows[0]?.entitlements || {}), eventId, normalized.seat_count],
    );
    await client.query(`update workspaces set plan_id=$2,updated_at=now() where id=$1`, [workspaceId, ["active", "trialing", "past_due"].includes(normalized.status) ? normalized.plan_id : "free"]);
  });
}

export async function processStripeWebhook(rawBody: Buffer, signature: string | undefined) {
  if (!signature) throw new ApiError(400, "STRIPE_SIGNATURE_MISSING", "Stripe signature is required.");
  const event = stripe().webhooks.constructEvent(rawBody, signature, requireConfigured("STRIPE_WEBHOOK_SECRET", env.STRIPE_WEBHOOK_SECRET) as string);
  const claimed = await query(
    `insert into stripe_events(event_id,event_type,livemode,payload,status) values($1,$2,$3,$4::jsonb,'processing')
     on conflict(event_id) do nothing returning event_id`,
    [event.id, event.type, event.livemode, JSON.stringify(event)],
  );
  if (!claimed.rowCount) {
    const reclaimed = await query(
      `update stripe_events set status='processing',attempts=attempts+1,last_error=null,payload=$2::jsonb,updated_at=now()
       where event_id=$1 and (status='failed' or (status='processing' and updated_at<now()-interval '5 minutes')) returning event_id`,
      [event.id, JSON.stringify(event)],
    );
    if (!reclaimed.rowCount) {
      const existing = await query<{ status: string }>(`select status from stripe_events where event_id=$1`, [event.id]);
      return { received: true, duplicate: existing.rows[0]?.status === "processed", inProgress: existing.rows[0]?.status === "processing" };
    }
  }
  try {
    if (event.type.startsWith("customer.subscription.")) await upsertSubscription(event.data.object as Stripe.Subscription, event.id);
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.subscription) await upsertSubscription(await stripe().subscriptions.retrieve(String(session.subscription)), event.id);
    }
    if (["invoice.payment_failed", "invoice.paid"].includes(event.type)) {
      const invoice = event.data.object as Stripe.Invoice;
      const parentSubscription = invoice.parent?.subscription_details?.subscription;
      if (parentSubscription) await upsertSubscription(await stripe().subscriptions.retrieve(String(parentSubscription)), event.id);
    }
    if (event.type === "customer.updated") {
      const customer = event.data.object as Stripe.Customer;
      await query(`update billing_customers set updated_at=now() where stripe_customer_id=$1`, [customer.id]);
    }
    await query(`update stripe_events set status='processed',processed_at=now(),updated_at=now() where event_id=$1`, [event.id]);
    return { received: true, duplicate: false };
  } catch (error) {
    await query(`update stripe_events set status='failed',last_error=$2,updated_at=now() where event_id=$1`, [event.id, error instanceof Error ? error.message : String(error)]);
    throw error;
  }
}

export async function refreshSubscriptionAsAdmin(adminId: string, workspaceId: string, requestId: string) {
  const record = await query<{ stripe_subscription_id: string }>(`select stripe_subscription_id from subscriptions where workspace_id=$1 order by updated_at desc limit 1`, [workspaceId]);
  if (!record.rows[0]) throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "No subscription was found.");
  const subscription = await stripe().subscriptions.retrieve(record.rows[0].stripe_subscription_id);
  await upsertSubscription(subscription, `admin-refresh:${requestId}`);
  await writeAudit({ actorId: adminId, action: "subscription.refresh", targetType: "workspace", targetId: workspaceId, requestId });
  return normalizeSubscription(subscription);
}
