import cron from 'node-cron';
import Stripe from 'stripe';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, isNotNull, ne } from 'drizzle-orm';
import { users, subscriptions } from '../../db/schema';
import { StorageService } from '../media/StorageService';
import { METERING_CRON_SCHEDULE } from '@ashare/constants';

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

const storageService = new StorageService();

export function startUsageMeteringCron(): void {
  console.info(`Usage metering cron scheduled: ${METERING_CRON_SCHEDULE}`);

  cron.schedule(METERING_CRON_SCHEDULE, async () => {
    console.info('Starting usage metering job...');
    try {
      await reportUsageForAllUsers();
      console.info('Usage metering job completed successfully');
    } catch (error) {
      console.error('Usage metering job failed:', error);
    }
  });
}

async function reportUsageForAllUsers(): Promise<void> {
  const db = getDb();
  const stripe = getStripe();

  // Get all users with active subscriptions that have metered items
  const activeSubscribers = await db
    .select({
      user_id: subscriptions.user_id,
      metered_item_id: subscriptions.metered_subscription_item_id,
      stripe_subscription_id: subscriptions.stripe_subscription_id,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, 'active'),
        isNotNull(subscriptions.metered_subscription_item_id),
      ),
    );

  const rawBucket = process.env.S3_RAW_BUCKET || 'ashare-raw';

  for (const sub of activeSubscribers) {
    if (!sub.metered_item_id) continue;

    try {
      // Calculate total storage from S3 for this user's projects
      // We use the storage_used_bytes from the users table which is more efficient
      const [user] = await db
        .select({ storage_used_bytes: users.storage_used_bytes })
        .from(users)
        .where(eq(users.id, sub.user_id))
        .limit(1);

      if (!user) continue;

      const storageGb = Math.ceil(user.storage_used_bytes / 1e9);

      // Report usage to Stripe
      await stripe.subscriptionItems.createUsageRecord(
        sub.metered_item_id,
        {
          quantity: storageGb,
          action: 'set',
          timestamp: Math.floor(Date.now() / 1000),
        },
      );

      console.info(`Reported ${storageGb} GB usage for user ${sub.user_id}`);
    } catch (error) {
      console.error(`Failed to report usage for user ${sub.user_id}:`, error);
    }
  }
}

export async function updateUserStorageUsage(userId: string): Promise<void> {
  const db = getDb();
  const rawBucket = process.env.S3_RAW_BUCKET || 'ashare-raw';
  const proxyBucket = process.env.S3_PROXY_BUCKET || 'ashare-proxy';

  try {
    const rawStorage = await storageService.getTotalStorageForPrefix(rawBucket, `raw/`);
    const proxyStorage = await storageService.getTotalStorageForPrefix(proxyBucket, `proxy/`);
    const totalBytes = rawStorage + proxyStorage;

    await db
      .update(users)
      .set({ storage_used_bytes: totalBytes })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error(`Failed to update storage usage for user ${userId}:`, error);
  }
}
