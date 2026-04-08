import Stripe from 'stripe';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { users, subscriptions } from '../../db/schema';
import { PLAN_LIMITS } from '@ashare/constants';
import type { UserPlan, BillingCycle } from '@ashare/types';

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

const PRICE_MAP: Record<string, string> = {
  'creator_monthly': 'STRIPE_PRICE_CREATOR_MONTHLY',
  'creator_annual': 'STRIPE_PRICE_CREATOR_ANNUAL',
  'pro_monthly': 'STRIPE_PRICE_PRO_MONTHLY',
  'pro_annual': 'STRIPE_PRICE_PRO_ANNUAL',
  'team_monthly': 'STRIPE_PRICE_TEAM_MONTHLY',
  'team_annual': 'STRIPE_PRICE_TEAM_ANNUAL',
};

function getPriceId(plan: string, cycle: BillingCycle): string {
  const envKey = PRICE_MAP[`${plan}_${cycle}`];
  if (!envKey) throw new Error(`No price mapping for ${plan}_${cycle}`);
  const priceId = process.env[envKey];
  if (!priceId) throw new Error(`${envKey} environment variable not set`);
  return priceId;
}

export class StripeService {
  async getOrCreateCustomer(userId: string, email: string, name: string): Promise<string> {
    const db = getDb();
    const stripe = getStripe();

    const [user] = await db
      .select({ stripe_customer_id: users.stripe_customer_id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (user?.stripe_customer_id) {
      return user.stripe_customer_id;
    }

    const customer = await stripe.customers.create({
      email,
      name,
      metadata: { ashare_user_id: userId },
    });

    await db
      .update(users)
      .set({ stripe_customer_id: customer.id })
      .where(eq(users.id, userId));

    return customer.id;
  }

  async createCheckoutSession(
    userId: string,
    email: string,
    name: string,
    plan: Exclude<UserPlan, 'free'>,
    billingCycle: BillingCycle,
    successUrl: string = `${process.env.APP_URL || 'http://localhost:3000'}/billing/success`,
    cancelUrl: string = `${process.env.APP_URL || 'http://localhost:3000'}/billing/cancel`,
  ): Promise<string> {
    const stripe = getStripe();
    const customerId = await this.getOrCreateCustomer(userId, email, name);
    const priceId = getPriceId(plan, billingCycle);

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl,
      metadata: {
        ashare_user_id: userId,
        plan,
        billing_cycle: billingCycle,
      },
      subscription_data: {
        metadata: {
          ashare_user_id: userId,
          plan,
        },
      },
    });

    if (!session.url) {
      throw new Error('Failed to create checkout session URL');
    }

    return session.url;
  }

  async createPortalSession(userId: string): Promise<string> {
    const stripe = getStripe();
    const db = getDb();

    const [user] = await db
      .select({ stripe_customer_id: users.stripe_customer_id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user?.stripe_customer_id) {
      throw new BillingError('NO_CUSTOMER', 'No Stripe customer found for this user');
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripe_customer_id,
      return_url: `${process.env.APP_URL || 'http://localhost:3000'}/settings`,
    });

    return session.url;
  }

  async getSubscription(userId: string): Promise<{
    subscription: typeof subscriptions.$inferSelect | null;
    usage: { storage_used_bytes: number; storage_quota_bytes: number };
  }> {
    const db = getDb();

    const [user] = await db
      .select({
        storage_used_bytes: users.storage_used_bytes,
        storage_quota_bytes: users.storage_quota_bytes,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.user_id, userId))
      .orderBy(subscriptions.created_at)
      .limit(1);

    return {
      subscription: sub || null,
      usage: {
        storage_used_bytes: user?.storage_used_bytes || 0,
        storage_quota_bytes: user?.storage_quota_bytes || 0,
      },
    };
  }
}

export class BillingError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'BillingError';
  }
}

export const stripeService = new StripeService();
