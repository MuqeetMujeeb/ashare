import Stripe from 'stripe';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { users, subscriptions } from '../../db/schema';
import { PLAN_LIMITS } from '@ashare/constants';
import type { UserPlan } from '@ashare/types';
import type { Request, Response } from 'express';

let dbInstance: ReturnType<typeof drizzle> | null = null;
let stripeInstance: Stripe | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

function getStripe(): Stripe {
  if (!stripeInstance) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('STRIPE_SECRET_KEY is required');
    stripeInstance = new Stripe(key, { apiVersion: '2024-06-20' });
  }
  return stripeInstance;
}

function planFromPriceId(priceId: string): UserPlan {
  const priceEnvMap: Record<string, UserPlan> = {};
  const envMappings: Array<[string, UserPlan]> = [
    ['STRIPE_PRICE_CREATOR_MONTHLY', 'creator' as UserPlan],
    ['STRIPE_PRICE_CREATOR_ANNUAL', 'creator' as UserPlan],
    ['STRIPE_PRICE_PRO_MONTHLY', 'pro' as UserPlan],
    ['STRIPE_PRICE_PRO_ANNUAL', 'pro' as UserPlan],
    ['STRIPE_PRICE_TEAM_MONTHLY', 'team' as UserPlan],
    ['STRIPE_PRICE_TEAM_ANNUAL', 'team' as UserPlan],
  ];

  for (const [envKey, plan] of envMappings) {
    const pid = process.env[envKey];
    if (pid) priceEnvMap[pid] = plan;
  }

  return priceEnvMap[priceId] || ('free' as UserPlan);
}

export async function handleStripeWebhook(req: Request, res: Response): Promise<void> {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    console.error('STRIPE_WEBHOOK_SECRET is not configured');
    res.status(500).json({ success: false, error: { code: 'CONFIG_ERROR', message: 'Webhook secret not configured' } });
    return;
  }

  const sig = req.headers['stripe-signature'] as string;
  if (!sig) {
    res.status(400).json({ success: false, error: { code: 'MISSING_SIGNATURE', message: 'Missing stripe-signature header' } });
    return;
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('Webhook signature verification failed:', message);
    res.status(400).json({ success: false, error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature verification failed' } });
    return;
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      case 'invoice.paid':
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        break;

      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;

      default:
        console.info(`Unhandled webhook event type: ${event.type}`);
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.error(`Error processing webhook event ${event.type}:`, error);
    res.status(500).json({ success: false, error: { code: 'PROCESSING_ERROR', message: 'Failed to process webhook event' } });
  }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const db = getDb();
  const stripe = getStripe();

  const userId = session.metadata?.ashare_user_id;
  if (!userId) {
    console.error('No ashare_user_id in checkout session metadata');
    return;
  }

  const subscriptionId = session.subscription as string;
  if (!subscriptionId) return;

  const stripeSubscription = await stripe.subscriptions.retrieve(subscriptionId);
  const priceId = stripeSubscription.items.data[0]?.price.id || '';
  const plan = planFromPriceId(priceId);
  const limits = PLAN_LIMITS[plan];

  // Create or update subscription record
  const existingSubs = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.user_id, userId))
    .limit(1);

  if (existingSubs.length > 0) {
    await db
      .update(subscriptions)
      .set({
        stripe_subscription_id: subscriptionId,
        stripe_price_id: priceId,
        plan,
        status: 'active',
        current_period_start: new Date(stripeSubscription.current_period_start * 1000),
        current_period_end: new Date(stripeSubscription.current_period_end * 1000),
        metered_subscription_item_id: stripeSubscription.items.data[1]?.id || null,
      })
      .where(eq(subscriptions.user_id, userId));
  } else {
    await db.insert(subscriptions).values({
      user_id: userId,
      stripe_subscription_id: subscriptionId,
      stripe_price_id: priceId,
      plan,
      status: 'active',
      current_period_start: new Date(stripeSubscription.current_period_start * 1000),
      current_period_end: new Date(stripeSubscription.current_period_end * 1000),
      metered_subscription_item_id: stripeSubscription.items.data[1]?.id || null,
    });
  }

  // Update user plan and quota
  await db
    .update(users)
    .set({
      plan,
      plan_status: 'active',
      storage_quota_bytes: limits.storage_quota_bytes,
    })
    .where(eq(users.id, userId));

  console.info(`User ${userId} provisioned with plan: ${plan}`);
}

async function handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
  const db = getDb();

  const subscriptionId = invoice.subscription as string;
  if (!subscriptionId) return;

  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripe_subscription_id, subscriptionId))
    .limit(1);

  if (!sub) return;

  await db
    .update(subscriptions)
    .set({
      status: 'active',
      current_period_start: invoice.period_start ? new Date(invoice.period_start * 1000) : undefined,
      current_period_end: invoice.period_end ? new Date(invoice.period_end * 1000) : undefined,
    })
    .where(eq(subscriptions.id, sub.id));

  await db
    .update(users)
    .set({ plan_status: 'active' })
    .where(eq(users.id, sub.user_id));
}

async function handlePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  const db = getDb();

  const subscriptionId = invoice.subscription as string;
  if (!subscriptionId) return;

  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripe_subscription_id, subscriptionId))
    .limit(1);

  if (!sub) return;

  await db
    .update(subscriptions)
    .set({ status: 'past_due' })
    .where(eq(subscriptions.id, sub.id));

  await db
    .update(users)
    .set({ plan_status: 'past_due' })
    .where(eq(users.id, sub.user_id));

  console.info(`Payment failed for user ${sub.user_id}, setting status to past_due`);
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
  const db = getDb();

  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripe_subscription_id, subscription.id))
    .limit(1);

  if (!sub) return;

  const freeLimits = PLAN_LIMITS['free' as UserPlan];

  await db
    .update(subscriptions)
    .set({ status: 'cancelled', cancel_at: new Date() })
    .where(eq(subscriptions.id, sub.id));

  await db
    .update(users)
    .set({
      plan: 'free',
      plan_status: 'cancelled',
      storage_quota_bytes: freeLimits.storage_quota_bytes,
    })
    .where(eq(users.id, sub.user_id));

  console.info(`Subscription deleted for user ${sub.user_id}, reverting to free plan`);
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
  const db = getDb();

  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripe_subscription_id, subscription.id))
    .limit(1);

  if (!sub) return;

  const priceId = subscription.items.data[0]?.price.id || '';
  const plan = planFromPriceId(priceId);
  const limits = PLAN_LIMITS[plan];

  const statusMap: Record<string, string> = {
    active: 'active',
    past_due: 'past_due',
    canceled: 'cancelled',
    trialing: 'trialing',
    incomplete: 'incomplete',
  };

  const mappedStatus = statusMap[subscription.status] || 'active';

  await db
    .update(subscriptions)
    .set({
      stripe_price_id: priceId,
      plan,
      status: mappedStatus as 'active',
      current_period_start: new Date(subscription.current_period_start * 1000),
      current_period_end: new Date(subscription.current_period_end * 1000),
      cancel_at: subscription.cancel_at ? new Date(subscription.cancel_at * 1000) : null,
    })
    .where(eq(subscriptions.id, sub.id));

  await db
    .update(users)
    .set({
      plan,
      plan_status: mappedStatus as 'active',
      storage_quota_bytes: limits.storage_quota_bytes,
    })
    .where(eq(users.id, sub.user_id));

  console.info(`Subscription updated for user ${sub.user_id}: plan=${plan}, status=${mappedStatus}`);
}
