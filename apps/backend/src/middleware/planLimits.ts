import type { Request, Response, NextFunction } from 'express';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, isNull, count } from 'drizzle-orm';
import { users, projects, projectMembers } from '../db/schema';
import { PLAN_LIMITS, PAST_DUE_READ_ONLY_DAYS } from '@ashare/constants';
import type { UserPlan } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const sql = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(sql);
  }
  return dbInstance;
}

export function checkStorageQuota() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
      return;
    }

    try {
      const db = getDb();
      const [user] = await db
        .select({
          storage_used_bytes: users.storage_used_bytes,
          storage_quota_bytes: users.storage_quota_bytes,
          plan_status: users.plan_status,
          updated_at: users.updated_at,
        })
        .from(users)
        .where(eq(users.id, req.user.sub))
        .limit(1);

      if (!user) {
        res.status(404).json({
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'User not found' },
        });
        return;
      }

      // Check grace period for past_due accounts
      if (user.plan_status === 'past_due') {
        const pastDueSince = new Date(user.updated_at);
        const daysPastDue = Math.floor(
          (Date.now() - pastDueSince.getTime()) / (1000 * 60 * 60 * 24),
        );

        if (daysPastDue > PAST_DUE_READ_ONLY_DAYS) {
          res.status(403).json({
            success: false,
            error: {
              code: 'ACCOUNT_PAST_DUE',
              message: 'Your account is past due. Please update your payment method to continue uploading.',
            },
          });
          return;
        }
      }

      if (user.plan_status === 'cancelled') {
        res.status(403).json({
          success: false,
          error: {
            code: 'SUBSCRIPTION_CANCELLED',
            message: 'Your subscription has been cancelled. Please resubscribe to upload.',
          },
        });
        return;
      }

      if (user.storage_used_bytes >= user.storage_quota_bytes) {
        res.status(403).json({
          success: false,
          error: {
            code: 'STORAGE_QUOTA_EXCEEDED',
            message: 'Storage quota exceeded. Please upgrade your plan or delete unused files.',
          },
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function checkProjectLimit() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
      return;
    }

    try {
      const db = getDb();
      const plan = req.user.plan as UserPlan;
      const limits = PLAN_LIMITS[plan];

      if (limits.max_projects === -1) {
        next();
        return;
      }

      const [result] = await db
        .select({ total: count() })
        .from(projects)
        .where(
          and(
            eq(projects.owner_id, req.user.sub),
            isNull(projects.deleted_at),
          ),
        );

      if (result && result.total >= limits.max_projects) {
        res.status(403).json({
          success: false,
          error: {
            code: 'PROJECT_LIMIT_REACHED',
            message: `Your ${plan} plan allows a maximum of ${limits.max_projects} project(s). Please upgrade your plan.`,
          },
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function checkEditorSeats(projectId?: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
      });
      return;
    }

    try {
      const db = getDb();
      const pid = projectId || req.params.id;

      // Get project owner's plan
      const [project] = await db
        .select({
          owner_id: projects.owner_id,
        })
        .from(projects)
        .where(eq(projects.id, pid))
        .limit(1);

      if (!project) {
        res.status(404).json({
          success: false,
          error: { code: 'PROJECT_NOT_FOUND', message: 'Project not found' },
        });
        return;
      }

      const [owner] = await db
        .select({ plan: users.plan })
        .from(users)
        .where(eq(users.id, project.owner_id))
        .limit(1);

      if (!owner) {
        res.status(404).json({
          success: false,
          error: { code: 'OWNER_NOT_FOUND', message: 'Project owner not found' },
        });
        return;
      }

      const limits = PLAN_LIMITS[owner.plan as UserPlan];

      const [editorCount] = await db
        .select({ total: count() })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.project_id, pid),
            eq(projectMembers.role, 'editor'),
            isNull(projectMembers.deleted_at),
          ),
        );

      if (editorCount && editorCount.total >= limits.editor_seats) {
        res.status(403).json({
          success: false,
          error: {
            code: 'EDITOR_SEATS_FULL',
            message: `This project has reached the maximum of ${limits.editor_seats} editor seat(s) for the ${owner.plan} plan.`,
          },
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
