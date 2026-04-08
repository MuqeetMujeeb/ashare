import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and } from 'drizzle-orm';
import { clips, projects, sessions } from '../../db/schema';
import { StorageService } from '../media/StorageService';
import { PRESIGNED_URL_TTL_SECONDS } from '@ashare/constants';
import type { Clip, ManifestEntry, ProjectManifest } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

const storageService = new StorageService();

export class ClipService {
  async getSessionClips(projectId: string, sessionId: string): Promise<Clip[]> {
    const db = getDb();

    const results = await db
      .select()
      .from(clips)
      .where(
        and(
          eq(clips.project_id, projectId),
          eq(clips.session_id, sessionId),
        ),
      )
      .orderBy(clips.created_at);

    return results.map((c) => ({
      id: c.id,
      session_id: c.session_id,
      project_id: c.project_id,
      filename: c.filename,
      storage_key: c.storage_key,
      size_bytes: c.size_bytes,
      duration_ms: c.duration_ms,
      resolution_width: c.resolution_width,
      resolution_height: c.resolution_height,
      fps: c.fps,
      codec: c.codec,
      status: c.status as Clip['status'],
      sha256_hash: c.sha256_hash,
      proxy_key: c.proxy_key,
      thumbnail_key: c.thumbnail_key,
      created_at: c.created_at.toISOString(),
    }));
  }

  async getClipDownloadUrl(clipId: string, userId: string): Promise<string> {
    const db = getDb();

    const [clip] = await db
      .select()
      .from(clips)
      .where(eq(clips.id, clipId))
      .limit(1);

    if (!clip) {
      throw new ClipError('NOT_FOUND', 'Clip not found');
    }

    if (!clip.storage_key) {
      throw new ClipError('NOT_READY', 'Clip is not yet ready for download');
    }

    const bucket = process.env.S3_RAW_BUCKET || 'ashare-raw';
    const url = await storageService.getPresignedDownloadUrl(
      bucket,
      clip.storage_key,
      PRESIGNED_URL_TTL_SECONDS,
      { 'x-amz-meta-user-id': userId },
    );

    return url;
  }

  async getProjectManifest(projectId: string): Promise<ProjectManifest> {
    const db = getDb();

    const [project] = await db
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      throw new ClipError('NOT_FOUND', 'Project not found');
    }

    const allClips = await db
      .select({
        clip_id: clips.id,
        session_id: clips.session_id,
        session_title: sessions.title,
        project_id: clips.project_id,
        filename: clips.filename,
        storage_key: clips.storage_key,
        sha256_hash: clips.sha256_hash,
        size_bytes: clips.size_bytes,
        duration_ms: clips.duration_ms,
        created_at: clips.created_at,
      })
      .from(clips)
      .innerJoin(sessions, eq(clips.session_id, sessions.id))
      .where(
        and(
          eq(clips.project_id, projectId),
          eq(clips.status, 'ready'),
        ),
      )
      .orderBy(clips.created_at);

    const entries: ManifestEntry[] = allClips
      .filter((c) => c.storage_key && c.sha256_hash)
      .map((c) => ({
        clip_id: c.clip_id,
        session_id: c.session_id,
        session_title: c.session_title,
        project_id: c.project_id,
        project_name: project.name,
        filename: c.filename,
        storage_key: c.storage_key!,
        sha256_hash: c.sha256_hash!,
        size_bytes: c.size_bytes,
        duration_ms: c.duration_ms,
        created_at: c.created_at.toISOString(),
      }));

    return {
      project_id: projectId,
      project_name: project.name,
      clips: entries,
      generated_at: new Date().toISOString(),
    };
  }
}

export class ClipError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'ClipError';
  }
}

export const clipService = new ClipService();
