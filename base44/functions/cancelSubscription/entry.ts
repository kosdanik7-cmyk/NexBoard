import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import Stripe from 'npm:stripe@14.21.0';

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Find the customer in Stripe
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    if (!customers.data.length) {
      return Response.json({ error: 'No Stripe customer found' }, { status: 404 });
    }

    const customer = customers.data[0];
    const subs = await stripe.subscriptions.list({ customer: customer.id, status: 'active', limit: 1 });
    const trialSubs = await stripe.subscriptions.list({ customer: customer.id, status: 'trialing', limit: 1 });

    const sub = subs.data[0] || trialSubs.data[0];
    if (!sub) {
      return Response.json({ error: 'No active subscription found' }, { status: 404 });
    }

    // Cancel at period end (not immediately)
    const cancelled = await stripe.subscriptions.update(sub.id, { cancel_at_period_end: true });

    // Update user record
    await base44.asServiceRole.entities.User.update(user.id, {
      subscription_status: 'canceled',
    });

    return Response.json({ 
      success: true, 
      cancel_at: cancelled.cancel_at,
      current_period_end: cancelled.current_period_end 
    });
  } catch (error) {
    console.error('Cancel subscription error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});