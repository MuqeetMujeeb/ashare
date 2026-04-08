import { Router } from 'express';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, desc, sql, and, gte, lte } from 'drizzle-orm';
import { users, projects, clips, auditLogs, subscriptions} from '../../db/schema';
import { authMiddleware } from '../../middleware/auth';
import { adminAuthMiddleware } from '../../middleware/adminAuth';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

// All admin routes require auth + admin role
router.use(authMiddleware, adminAuthMiddleware);

// === Dashboard Stats ===

router.get(
  '/stats',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = getDb();

      const [userCount] = await db.select({ total: sql<number>`count(*)::int` }).from(users);
      const [projectCount] = await db.select({ total: sql<number>`count(*)::int` }).from(projects);
      const [clipCount] = await db.select({ total: sql<number>`count(*)::int` }).from(clips);
      const [totalStorage] = await db.select({ total: sql<number>`coalesce(sum(storage_used_bytes), 0)::bigint` }).from(users);
      const [activeSubscriptions] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(subscriptions)
        .where(eq(subscriptions.status, 'active'));

      // Users by plan
      const planBreakdown = await db
        .select({
          plan: users.plan,
          count: sql<number>`count(*)::int`,
        })
        .from(users)
        .groupBy(users.plan);

      // Signups last 30 days
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const [recentSignups] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(users)
        .where(gte(users.created_at, thirtyDaysAgo));

      res.json({
        success: true,
        data: {
          total_users: userCount?.total || 0,
          total_projects: projectCount?.total || 0,
          total_clips: clipCount?.total || 0,
          total_storage_bytes: totalStorage?.total || 0,
          active_subscriptions: activeSubscriptions?.total || 0,
          recent_signups_30d: recentSignups?.total || 0,
          plan_breakdown: planBreakdown,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

// === Users Management ===

router.get(
  '/users',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.page_size as string) || 50;
      const offset = (page - 1) * pageSize;

      const results = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          plan: users.plan,
          plan_status: users.plan_status,
          storage_used_bytes: users.storage_used_bytes,
          storage_quota_bytes: users.storage_quota_bytes,
          role: users.role,
          created_at: users.created_at,
        })
        .from(users)
        .orderBy(desc(users.created_at))
        .limit(pageSize)
        .offset(offset);

      const [countResult] = await db.select({ total: sql<number>`count(*)::int` }).from(users);

      res.json({
        success: true,
        data: {
          items: results,
          total: countResult?.total || 0,
          page,
          page_size: pageSize,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/users/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, req.params.id))
        .limit(1);

      if (!user) {
        res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
        return;
      }

      const { password_hash, ...safeUser } = user;
      res.json({ success: true, data: safeUser });
    } catch (error) {
      next(error);
    }
  },
);

// === Audit Logs ===

router.get(
  '/audit-logs',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.page_size as string) || 50;
      const offset = (page - 1) * pageSize;

      const conditions = [];
      if (req.query.actor_id) {
        conditions.push(eq(auditLogs.actor_id, req.query.actor_id as string));
      }
      if (req.query.action) {
        conditions.push(eq(auditLogs.action, req.query.action as string));
      }
      if (req.query.resource_type) {
        conditions.push(eq(auditLogs.resource_type, req.query.resource_type as string));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const results = await db
        .select()
        .from(auditLogs)
        .where(whereClause)
        .orderBy(desc(auditLogs.created_at))
        .limit(pageSize)
        .offset(offset);

      const [countResult] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(auditLogs)
        .where(whereClause);

      res.json({
        success: true,
        data: {
          items: results,
          total: countResult?.total || 0,
          page,
          page_size: pageSize,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

// === Feature Flags ===

router.get(
  '/feature-flags',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const { featureFlags } = await import('../../db/schema');
      const results = await db.select().from(featureFlags);
      res.json({ success: true, data: results });
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/feature-flags/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const db = getDb();
      const { featureFlags } = await import('../../db/schema');
      const [updated] = await db
        .update(featureFlags)
        .set({
          enabled: req.body.enabled,
          rollout_percentage: req.body.rollout_percentage,
        })
        .where(eq(featureFlags.id, req.params.id))
        .returning();

      if (!updated) {
        res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Feature flag not found' } });
        return;
      }

      res.json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
