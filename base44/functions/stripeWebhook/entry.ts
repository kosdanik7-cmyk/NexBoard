import { createClientFromRequest } from 'npm:@base44/sdk@0.8.21';
import Stripe from 'npm:stripe@14.21.0';

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));
const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

// Maps a Stripe price object → plan name. Secrets may hold either
// price IDs (price_...) or product IDs (prod_...), so match on both.
function planFromPrice(price) {
  if (!price) return null;
  const map = {
    [Deno.env.get("STRIPE_PRO_MONTHLY_PRICE_ID")]:   "pro",
    [Deno.env.get("STRIPE_PRO_ANNUAL_PRICE_ID")]:     "pro",
    [Deno.env.get("STRIPE_ULTRA_MONTHLY_PRICE_ID")]:  "ultra",
    [Deno.env.get("STRIPE_ULTRA_ANNUAL_PRICE_ID")]:   "ultra",
  };
  const productId = typeof price.product === 'string' ? price.product : price.product?.id;
  return map[price.id] || map[productId] || null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  // Signature verification is mandatory — never process unverified events.
  if (!webhookSecret) {
    console.error("STRIPE_WEBHOOK_SECRET is not configured");
    return new Response("Webhook secret not configured", { status: 500 });
  }
  if (!sig) {
    return new Response("Missing stripe-signature header", { status: 400 });
  }

  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig, webhookSecret);
  } catch (err) {
    return new Response(`Webhook signature error: ${err.message}`, { status: 400 });
  }

  const base44 = createClientFromRequest(req);

  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        const sub = event.data.object;
        const customer = await stripe.customers.retrieve(sub.customer);
        const email = customer.email;
        if (!email) break;

        const plan = planFromPrice(sub.items?.data?.[0]?.price) || "free";
        const status = sub.status; // active, trialing, past_due, canceled, etc.

        const users = await base44.asServiceRole.entities.User.filter({ email });
        if (users?.length > 0) {
          await base44.asServiceRole.entities.User.update(users[0].id, {
            subscription_plan: plan,
            subscription_status: status,
            stripe_customer_id: sub.customer,
            stripe_subscription_id: sub.id,
          });
        }
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const customer = await stripe.customers.retrieve(sub.customer);
        const email = customer.email;
        if (!email) break;

        const users = await base44.asServiceRole.entities.User.filter({ email });
        if (users?.length > 0) {
          await base44.asServiceRole.entities.User.update(users[0].id, {
            subscription_plan: "free",
            subscription_status: "inactive",
          });
        }
        break;
      }

      case "invoice.paid":
      case "invoice.payment_succeeded": {
        const invoice = event.data.object;
        const customer = await stripe.customers.retrieve(invoice.customer);
        const email = customer.email;
        if (!email) break;

        const plan = planFromPrice(invoice.lines?.data?.[0]?.price);
        if (!plan) break;

        const users = await base44.asServiceRole.entities.User.filter({ email });
        if (users?.length > 0) {
          await base44.asServiceRole.entities.User.update(users[0].id, {
            subscription_plan: plan,
            subscription_status: "active",
          });
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object;
        const customer = await stripe.customers.retrieve(invoice.customer);
        const email = customer.email;
        if (!email) break;

        const users = await base44.asServiceRole.entities.User.filter({ email });
        if (users?.length > 0) {
          await base44.asServiceRole.entities.User.update(users[0].id, {
            subscription_status: "past_due",
          });
        }
        break;
      }

      default:
        break;
    }
  } catch (err) {
    console.error("Webhook handler error:", err.message);
    return Response.json({ error: err.message }, { status: 500 });
  }

  return Response.json({ received: true });
});
