import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import Stripe from 'npm:stripe@14.21.0';

function safeAppOrigin(req: Request): string {
  const configured = Deno.env.get("PUBLIC_APP_URL");
  if (configured) return configured.replace(/\/$/, "");
  try {
    const candidate = new URL(req.headers.get("origin") || "");
    const host = candidate.hostname.toLowerCase();
    if (candidate.protocol === "https:" && (host === "nexboard.ca" || host === "www.nexboard.ca" || host === "nexboard-silk.vercel.app" || host.endsWith(".base44.app"))) {
      return candidate.origin;
    }
  } catch { /* use canonical origin */ }
  return "https://nexboard.ca";
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));

    // Price IDs come from environment secrets so switching Stripe accounts
    // only requires updating the secrets — no code changes.
    const PRICE_IDS = {
      pro: {
        monthly: Deno.env.get("STRIPE_PRO_MONTHLY_PRICE_ID"),
        annual:  Deno.env.get("STRIPE_PRO_ANNUAL_PRICE_ID"),
      },
      ultra: {
        monthly: Deno.env.get("STRIPE_ULTRA_MONTHLY_PRICE_ID"),
        annual:  Deno.env.get("STRIPE_ULTRA_ANNUAL_PRICE_ID"),
      },
    };

    const { plan, billingCycle } = await req.json();
    if (!plan) return Response.json({ error: 'plan required' }, { status: 400 });

    const cycle = billingCycle === 'monthly' ? 'monthly' : 'annual';
    let priceId = PRICE_IDS[plan]?.[cycle];

    if (!priceId) {
      return Response.json({ error: 'This subscription option is temporarily unavailable.' }, { status: 503 });
    }

    // Accept either a price ID (price_...) or a product ID (prod_...) in the secret.
    // For products, resolve the recurring price matching the billing cycle.
    if (priceId.startsWith('prod_')) {
      const interval = cycle === 'monthly' ? 'month' : 'year';
      const prices = await stripe.prices.list({ product: priceId, active: true, limit: 10 });
      const match = prices.data.find(p => p.recurring?.interval === interval) || prices.data.find(p => p.recurring);
      if (!match) {
        console.error(`[checkout] No recurring price found on product ${priceId}`);
        return Response.json({ error: 'This subscription option is temporarily unavailable.' }, { status: 503 });
      }
      priceId = match.id;
      console.log(`[checkout] Resolved product to price ${priceId}`);
    } else {
      // Verify price exists in Stripe before creating session
      try {
        await stripe.prices.retrieve(priceId);
      } catch (e) {
        console.error(`[checkout] Price ${priceId} not found in Stripe:`, e.message);
        return Response.json({ error: 'This subscription option is temporarily unavailable.' }, { status: 503 });
      }
    }

    const origin = safeAppOrigin(req);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: user.email,
      success_url: `${origin}/UpgradeProSuccess?plan=${plan}&checkout=success`,
      cancel_url: `${origin}/pricing?checkout=cancelled`,
      metadata: {
        userId: user.id,
        billingCycle: cycle,
        plan,
        base44_app_id: Deno.env.get("BASE44_APP_ID"),
      },
    });
    console.log(`[checkout] Session created: ${session.id}`);

    return Response.json({ url: session.url });
  } catch (error) {
    console.error('[checkout] Error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
