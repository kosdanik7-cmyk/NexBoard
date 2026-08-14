import { createClientFromRequest } from 'npm:@base44/sdk@0.8.20';
import Stripe from 'npm:stripe@14.21.0';

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));

function safeAppOrigin(req) {
  const configured = Deno.env.get("PUBLIC_APP_URL");
  if (configured) return configured.replace(/\/$/, "");
  try {
    const candidate = new URL(req.headers.get("origin") || "");
    const host = candidate.hostname.toLowerCase();
    if (candidate.protocol === "https:" && (host === "nexboard.ca" || host === "www.nexboard.ca" || host === "nexboard-silk.vercel.app" || host.endsWith(".base44.app"))) return candidate.origin;
  } catch { /* canonical fallback */ }
  return "https://nexboard.ca";
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    // Find or create Stripe customer
    let customerId;
    const storedCustomer = user.stripe_customer_id
      ? await stripe.customers.retrieve(user.stripe_customer_id).catch(() => null)
      : null;
    const customers = storedCustomer ? { data: [storedCustomer] } : await stripe.customers.list({ email: user.email, limit: 1 });
    if (customers.data.length === 0 || customers.data[0].deleted) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.full_name || user.email,
      });
      customerId = customer.id;
    } else {
      customerId = customers.data[0].id;
    }

    const origin = safeAppOrigin(req);
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${origin}/Profile?tab=subscription`,
    });

    return Response.json({ url: session.url });
  } catch (error) {
    return Response.json({ error: "Could not open the billing portal" }, { status: 500 });
  }
});
