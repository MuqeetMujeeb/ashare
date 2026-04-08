import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, desc, sql } from 'drizzle-orm';
import { versions, users } from '../../db/schema';
import type { Version, PaginatedResponse, VersionStatus } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

export class VersionService {
  async listVersions(projectId: string, page: number = 1, pageSize: number = 20): Promise<PaginatedResponse<Version>> {
    const db = getDb();
    const offset = (page - 1) * pageSize;

    const results = await db
      .select()
      .from(versions)
      .where(eq(versions.project_id, projectId))
      .orderBy(desc(versions.created_at))
      .limit(pageSize)
      .offset(offset);

    const [countResult] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(versions)
      .where(eq(versions.project_id, projectId));

    const total = countResult?.total || 0;

    return {
      items: results.map((v) => this.mapVersion(v)),
      total,
      page,
      page_size: pageSize,
      total_pages: Math.ceil(total / pageSize),
    };
  }

  async createVersion(
    projectId: string,
    uploadedBy: string,
    title: string,
    storageKey: string,
    sizeBytes: number,
    durationMs: number = 0,
    sessionId?: string,
  ): Promise<Version> {
    const db = getDb();

    const [version] = await db
      .insert(versions)
      .values({
        project_id: projectId,
        session_id: sessionId || null,
        uploaded_by: uploadedBy,
        title,
        storage_key: storageKey,
        size_bytes: sizeBytes,
        duration_ms: durationMs,
        status: 'pending',
      })
      .returning();

    if (!version) {
      throw new Error('Failed to create version');
    }

    return this.mapVersion(version);
  }

  async approveVersion(versionId: string, approvedBy: string): Promise<Version> {
    const db = getDb();

    const [version] = await db
      .select()
      .from(versions)
      .where(eq(versions.id, versionId))
      .limit(1);

    if (!version) {
      throw new VersionError('NOT_FOUND', 'Version not found');
    }

    if (version.status !== 'pending') {
      throw new VersionError('INVALID_STATUS', `Cannot approve a version with status: ${version.status}`);
    }

    const [updated] = await db
      .update(versions)
      .set({
        status: 'approved',
        approved_by: approvedBy,
        approved_at: new Date(),
      })
      .where(eq(versions.id, versionId))
      .returning();

    if (!updated) {
      throw new Error('Failed to update version');
    }

    return this.mapVersion(updated);
  }

  async rejectVersion(versionId: string, _reason: string): Promise<Version> {
    const db = getDb();

    const [version] = await db
      .select()
      .from(versions)
      .where(eq(versions.id, versionId))
      .limit(1);

    if (!version) {
      throw new VersionError('NOT_FOUND', 'Version not found');
    }

    if (version.status !== 'pending') {
      throw new VersionError('INVALID_STATUS', `Cannot reject a version with status: ${version.status}`);
    }

    const [updated] = await db
      .update(versions)
      .set({ status: 'rejected' })
      .where(eq(versions.id, versionId))
      .returning();

    if (!updated) {
      throw new Error('Failed to update version');
    }

    return this.mapVersion(updated);
  }

  private mapVersion(v: typeof versions.$inferSelect): Version {
    return {
      id: v.id,
      project_id: v.project_id,
      session_id: v.session_id,
      uploaded_by: v.uploaded_by,
      title: v.title,
      storage_key: v.storage_key,
      size_bytes: v.size_bytes,
      duration_ms: v.duration_ms,
      status: v.status as VersionStatus,
      approved_by: v.approved_by,
      approved_at: v.approved_at?.toISOString() || null,
      created_at: v.created_at.toISOString(),
    };
  }
}

export class VersionError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'VersionError';
  }
}

export const versionService = new VersionService();
