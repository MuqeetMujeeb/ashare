import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, isNull, desc, sql } from 'drizzle-orm';
import { comments, users } from '../../db/schema';
import type { Comment, PaginatedResponse } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

export class CommentService {
  async createComment(
    projectId: string,
    authorId: string,
    body: string,
    versionId?: string,
    clipId?: string,
    timecodeMs?: number,
    parentId?: string,
  ): Promise<Comment> {
    const db = getDb();

    const [comment] = await db
      .insert(comments)
      .values({
        project_id: projectId,
        author_id: authorId,
        body,
        version_id: versionId || null,
        clip_id: clipId || null,
        timecode_ms: timecodeMs ?? null,
        parent_id: parentId || null,
      })
      .returning();

    if (!comment) {
      throw new Error('Failed to create comment');
    }

    return this.mapComment(comment);
  }

  async getComments(
    projectId: string,
    options: {
      versionId?: string;
      clipId?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ): Promise<PaginatedResponse<Comment & { author_name: string; author_email: string }>> {
    const db = getDb();
    const page = options.page || 1;
    const pageSize = options.pageSize || 50;
    const offset = (page - 1) * pageSize;

    const conditions = [
      eq(comments.project_id, projectId),
      isNull(comments.deleted_at),
    ];

    if (options.versionId) {
      conditions.push(eq(comments.version_id, options.versionId));
    }
    if (options.clipId) {
      conditions.push(eq(comments.clip_id, options.clipId));
    }

    const results = await db
      .select({
        id: comments.id,
        project_id: comments.project_id,
        version_id: comments.version_id,
        clip_id: comments.clip_id,
        author_id: comments.author_id,
        body: comments.body,
        timecode_ms: comments.timecode_ms,
        parent_id: comments.parent_id,
        created_at: comments.created_at,
        deleted_at: comments.deleted_at,
        author_name: users.name,
        author_email: users.email,
      })
      .from(comments)
      .innerJoin(users, eq(comments.author_id, users.id))
      .where(and(...conditions))
      .orderBy(desc(comments.created_at))
      .limit(pageSize)
      .offset(offset);

    const [countResult] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(comments)
      .where(and(...conditions));

    const total = countResult?.total || 0;

    return {
      items: results.map((r) => ({
        ...this.mapComment(r),
        author_name: r.author_name,
        author_email: r.author_email,
      })),
      total,
      page,
      page_size: pageSize,
      total_pages: Math.ceil(total / pageSize),
    };
  }

  async deleteComment(commentId: string, userId: string): Promise<void> {
    const db = getDb();

    const [comment] = await db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), isNull(comments.deleted_at)))
      .limit(1);

    if (!comment) {
      throw new CommentError('NOT_FOUND', 'Comment not found');
    }

    if (comment.author_id !== userId) {
      throw new CommentError('FORBIDDEN', 'You can only delete your own comments');
    }

    await db
      .update(comments)
      .set({ deleted_at: new Date() })
      .where(eq(comments.id, commentId));
  }

  private mapComment(c: {
    id: string;
    project_id: string;
    version_id: string | null;
    clip_id: string | null;
    author_id: string;
    body: string;
    timecode_ms: number | null;
    parent_id: string | null;
    created_at: Date | string;
    deleted_at: Date | null;
  }): Comment {
    return {
      id: c.id,
      project_id: c.project_id,
      version_id: c.version_id,
      clip_id: c.clip_id,
      author_id: c.author_id,
      body: c.body,
      timecode_ms: c.timecode_ms,
      parent_id: c.parent_id,
      created_at: c.created_at instanceof Date ? c.created_at.toISOString() : c.created_at,
      deleted_at: c.deleted_at?.toISOString() || null,
    };
  }
}

export class CommentError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'CommentError';
  }
}

export const commentService = new CommentService();
