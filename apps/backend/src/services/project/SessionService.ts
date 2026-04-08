import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, desc, sql } from 'drizzle-orm';
import { sessions } from '../../db/schema';
import type { Session, PaginatedResponse } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

export class SessionService {
  async listSessions(projectId: string, page: number = 1, pageSize: number = 20): Promise<PaginatedResponse<Session>> {
    const db = getDb();
    const offset = (page - 1) * pageSize;

    const results = await db
      .select()
      .from(sessions)
      .where(eq(sessions.project_id, projectId))
      .orderBy(desc(sessions.created_at))
      .limit(pageSize)
      .offset(offset);

    const [countResult] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(sessions)
      .where(eq(sessions.project_id, projectId));

    const total = countResult?.total || 0;

    return {
      items: results.map((s) => ({
        id: s.id,
        project_id: s.project_id,
        creator_id: s.creator_id,
        title: s.title,
        recorded_at: s.recorded_at.toISOString(),
        status: s.status as Session['status'],
        total_chunks: s.total_chunks,
        uploaded_chunks: s.uploaded_chunks,
        created_at: s.created_at.toISOString(),
        updated_at: s.updated_at.toISOString(),
      })),
      total,
      page,
      page_size: pageSize,
      total_pages: Math.ceil(total / pageSize),
    };
  }

  async createSession(
    projectId: string,
    creatorId: string,
    title: string,
  ): Promise<Session> {
    const db = getDb();

    const [session] = await db
      .insert(sessions)
      .values({
        project_id: projectId,
        creator_id: creatorId,
        title,
        status: 'recording',
      })
      .returning();

    if (!session) {
      throw new Error('Failed to create session');
    }

    return {
      id: session.id,
      project_id: session.project_id,
      creator_id: session.creator_id,
      title: session.title,
      recorded_at: session.recorded_at.toISOString(),
      status: session.status as Session['status'],
      total_chunks: session.total_chunks,
      uploaded_chunks: session.uploaded_chunks,
      created_at: session.created_at.toISOString(),
      updated_at: session.updated_at.toISOString(),
    };
  }

  async updateStatus(sessionId: string, status: Session['status']): Promise<void> {
    const db = getDb();
    await db
      .update(sessions)
      .set({ status })
      .where(eq(sessions.id, sessionId));
  }

  async getSession(sessionId: string): Promise<Session | null> {
    const db = getDb();
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);

    if (!session) return null;

    return {
      id: session.id,
      project_id: session.project_id,
      creator_id: session.creator_id,
      title: session.title,
      recorded_at: session.recorded_at.toISOString(),
      status: session.status as Session['status'],
      total_chunks: session.total_chunks,
      uploaded_chunks: session.uploaded_chunks,
      created_at: session.created_at.toISOString(),
      updated_at: session.updated_at.toISOString(),
    };
  }
}

export const sessionService = new SessionService();
