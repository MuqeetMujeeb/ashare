import type { Request, Response, NextFunction } from 'express';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { auditLogs } from '../db/schema';
import type { AuditAction, ResourceType } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const sql = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(sql);
  }
  return dbInstance;
}

export async function writeAuditLog(
  actorId: string,
  action: AuditAction | string,
  resourceType: ResourceType | string,
  resourceId: string,
  metadata: Record<string, unknown>,
  req: Request,
): Promise<void> {
  const db = getDb();
  const forwarded = req.headers['x-forwarded-for'];
  const ipAddress = typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : req.ip || null;

  const actorRole = req.user?.role || req.user?.plan || 'unknown';

  try {
    await db.insert(auditLogs).values({
      actor_id: actorId,
      actor_role: actorRole,
      action: action,
      resource_type: resourceType,
      resource_id: resourceId,
      ip_address: ipAddress,
      metadata: metadata,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export function auditMiddleware(
  action: AuditAction | string,
  resourceType: ResourceType | string,
  getResourceId: (req: Request) => string = (req) => req.params.id || 'unknown',
  getMetadata: (req: Request, res: Response) => Record<string, unknown> = () => ({}),
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const originalJson = res.json.bind(res);

    res.json = function (body: unknown) {
      if (req.user && res.statusCode >= 200 && res.statusCode < 400) {
        const resourceId = getResourceId(req);
        const metadata = getMetadata(req, res);

        writeAuditLog(
          req.user.sub,
          action,
          resourceType,
          resourceId,
          metadata,
          req,
        ).catch((err: Error) => {
          console.error('Audit log error:', err.message);
        });
      }

      return originalJson(body);
    };

    next();
  };
}
