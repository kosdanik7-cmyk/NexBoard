import { createClientFromRequest } from 'npm:@base44/sdk@0.8.20';
import Stripe from 'npm:stripe@14.21.0';

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));

const PRICE_PLAN_MAP = {};
const pro_monthly = Deno.env.get("STRIPE_PRO_MONTHLY_PRICE_ID");
const pro_annual = Deno.env.get("STRIPE_PRO_ANNUAL_PRICE_ID");
const ultra_monthly = Deno.env.get("STRIPE_ULTRA_MONTHLY_PRICE_ID");
const ultra_annual = Deno.env.get("STRIPE_ULTRA_ANNUAL_PRICE_ID");
if (pro_monthly) PRICE_PLAN_MAP[pro_monthly] = "pro";
if (pro_annual) PRICE_PLAN_MAP[pro_annual] = "pro";
if (ultra_monthly) PRICE_PLAN_MAP[ultra_monthly] = "ultra";
if (ultra_annual) PRICE_PLAN_MAP[ultra_annual] = "ultra";

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (!customers.data.length) {
      return Response.json({ plan: "free", status: "inactive", invoices: [], trial_end: null, current_period_end: null });
    }

    const customer = customers.data[0];
    const [subs, invoices] = await Promise.all([
      stripe.subscriptions.list({ customer: customer.id, limit: 1, status: "all" }),
      stripe.invoices.list({ customer: customer.id, limit: 12 }),
    ]);

    const sub = subs.data[0];
    let plan = "free";
    let status = "inactive";
    let trialEnd = null;
    let currentPeriodEnd = null;

    if (sub) {
      status = sub.status;
      trialEnd = sub.trial_end;
      currentPeriodEnd = sub.current_period_end;
      const price = sub.items.data[0]?.price;
      const productId = typeof price?.product === 'string' ? price?.product : price?.product?.id;
      plan = PRICE_PLAN_MAP[price?.id] || PRICE_PLAN_MAP[productId] || "free";

      // Sync plan to user record
      if (sub.status === "active" || sub.status === "trialing") {
        await base44.asServiceRole.entities.User.update(user.id, {
          subscription_plan: plan,
          subscription_status: sub.status,
          stripe_customer_id: customer.id,
          stripe_subscription_id: sub.id,
        });
      } else if (sub.status === "canceled" || sub.status === "incomplete_expired") {
        await base44.asServiceRole.entities.User.update(user.id, {
          subscription_plan: "free",
          subscription_status: "inactive",
        });
        plan = "free";
      }
    }

    return Response.json({
      plan,
      status,
      trial_end: trialEnd,
      current_period_end: currentPeriodEnd,
      invoices: invoices.data.map(inv => ({
        id: inv.id,
        created: inv.created,
        amount_paid: inv.amount_paid,
        amount_due: inv.amount_due,
        status: inv.status,
        invoice_pdf: inv.invoice_pdf,
        hosted_invoice_url: inv.hosted_invoice_url,
        description: inv.lines?.data?.[0]?.description || "NexBoard Subscription",
      })),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});