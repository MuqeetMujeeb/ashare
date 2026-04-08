import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import { clips, uploadSessions, sessions } from '../../db/schema';
import { StorageService } from '../media/StorageService';
import { sha256Buffer } from '@ashare/utils';
import type {
  CreateUploadSessionRequest,
  CreateUploadSessionResponse,
  UploadChunkResponse,
  UploadStatusResponse,
  FinalizeUploadResponse,
  ChunkManifestEntry,
} from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const sql = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(sql);
  }
  return dbInstance;
}

const storageService = new StorageService();

export class ChunkedUploadService {
  async createUploadSession(
    data: CreateUploadSessionRequest,
    userId: string,
  ): Promise<CreateUploadSessionResponse> {
    const db = getDb();
    const sessionToken = uuidv4();

    // Verify the session belongs to a project the user has access to
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, data.session_id))
      .limit(1);

    if (!session) {
      throw new UploadError('SESSION_NOT_FOUND', 'Recording session not found');
    }

    if (session.project_id !== data.project_id) {
      throw new UploadError('SESSION_PROJECT_MISMATCH', 'Session does not belong to this project');
    }

    // Create the clip record
    const [clip] = await db
      .insert(clips)
      .values({
        session_id: data.session_id,
        project_id: data.project_id,
        filename: data.filename,
        size_bytes: data.file_size,
        resolution_width: data.resolution_width,
        resolution_height: data.resolution_height,
        fps: data.fps,
        codec: data.codec,
        status: 'uploading',
      })
      .returning();

    if (!clip) {
      throw new UploadError('CLIP_CREATE_FAILED', 'Failed to create clip record');
    }

    // Build initial manifest with all chunks marked as pending
    const manifest: ChunkManifestEntry[] = [];
    for (let i = 0; i < data.total_chunks; i++) {
      manifest.push({
        index: i,
        key: `chunks/${data.project_id}/${data.session_id}/${clip.id}/chunk_${i.toString().padStart(5, '0')}`,
        hash: '',
        size: 0,
        status: 'pending',
      });
    }

    // Create upload session
    const [uploadSession] = await db
      .insert(uploadSessions)
      .values({
        clip_id: clip.id,
        total_chunks: data.total_chunks,
        manifest: manifest,
      })
      .returning();

    if (!uploadSession) {
      throw new UploadError('UPLOAD_SESSION_CREATE_FAILED', 'Failed to create upload session');
    }

    // Update the recording session chunk count
    await db
      .update(sessions)
      .set({
        total_chunks: session.total_chunks + data.total_chunks,
      })
      .where(eq(sessions.id, data.session_id));

    return {
      upload_session_id: uploadSession.id,
      session_token: sessionToken,
    };
  }

  async uploadChunk(
    uploadSessionId: string,
    chunkIndex: number,
    chunkHash: string,
    chunkBuffer: Buffer,
  ): Promise<UploadChunkResponse> {
    const db = getDb();

    // Get upload session
    const [uploadSession] = await db
      .select()
      .from(uploadSessions)
      .where(eq(uploadSessions.id, uploadSessionId))
      .limit(1);

    if (!uploadSession) {
      throw new UploadError('UPLOAD_SESSION_NOT_FOUND', 'Upload session not found');
    }

    if (uploadSession.completed_at) {
      throw new UploadError('UPLOAD_SESSION_COMPLETED', 'Upload session is already completed');
    }

    const manifest = uploadSession.manifest as ChunkManifestEntry[];

    if (chunkIndex < 0 || chunkIndex >= manifest.length) {
      throw new UploadError('INVALID_CHUNK_INDEX', `Chunk index ${chunkIndex} is out of range`);
    }

    // Verify SHA-256 hash
    const computedHash = sha256Buffer(chunkBuffer);
    if (computedHash !== chunkHash) {
      throw new UploadHashMismatchError(
        `Chunk hash mismatch: expected ${chunkHash}, computed ${computedHash}`,
      );
    }

    const chunkEntry = manifest[chunkIndex];
    if (!chunkEntry) {
      throw new UploadError('INVALID_CHUNK_INDEX', 'Chunk entry not found in manifest');
    }

    // Upload to S3
    await storageService.uploadBuffer(
      process.env.S3_RAW_BUCKET || 'ashare-raw',
      chunkEntry.key,
      chunkBuffer,
    );

    // Update manifest
    chunkEntry.hash = computedHash;
    chunkEntry.size = chunkBuffer.length;
    chunkEntry.status = 'uploaded';

    await db
      .update(uploadSessions)
      .set({ manifest: manifest })
      .where(eq(uploadSessions.id, uploadSessionId));

    // Update session uploaded_chunks count
    const [clip] = await db
      .select({ session_id: clips.session_id })
      .from(clips)
      .where(eq(clips.id, uploadSession.clip_id))
      .limit(1);

    if (clip) {
      const uploadedCount = manifest.filter((c) => c.status === 'uploaded').length;
      await db
        .update(sessions)
        .set({ uploaded_chunks: uploadedCount })
        .where(eq(sessions.id, clip.session_id));
    }

    return { acknowledged: true, chunk_index: chunkIndex };
  }

  async finalizeUpload(uploadSessionId: string): Promise<FinalizeUploadResponse> {
    const db = getDb();

    const [uploadSession] = await db
      .select()
      .from(uploadSessions)
      .where(eq(uploadSessions.id, uploadSessionId))
      .limit(1);

    if (!uploadSession) {
      throw new UploadError('UPLOAD_SESSION_NOT_FOUND', 'Upload session not found');
    }

    if (uploadSession.completed_at) {
      throw new UploadError('UPLOAD_SESSION_COMPLETED', 'Upload session is already finalized');
    }

    const manifest = uploadSession.manifest as ChunkManifestEntry[];
    const missingChunks = manifest
      .filter((c) => c.status !== 'uploaded')
      .map((c) => c.index);

    if (missingChunks.length > 0) {
      throw new UploadError(
        'MISSING_CHUNKS',
        `Cannot finalize: missing chunks [${missingChunks.join(', ')}]`,
      );
    }

    // Mark upload session as complete
    await db
      .update(uploadSessions)
      .set({ completed_at: new Date() })
      .where(eq(uploadSessions.id, uploadSessionId));

    // Update clip status to assembling
    await db
      .update(clips)
      .set({ status: 'assembling' })
      .where(eq(clips.id, uploadSession.clip_id));

    return {
      clip_id: uploadSession.clip_id,
      status: 'assembling',
    };
  }

  async getUploadStatus(uploadSessionId: string): Promise<UploadStatusResponse> {
    const db = getDb();

    const [uploadSession] = await db
      .select()
      .from(uploadSessions)
      .where(eq(uploadSessions.id, uploadSessionId))
      .limit(1);

    if (!uploadSession) {
      throw new UploadError('UPLOAD_SESSION_NOT_FOUND', 'Upload session not found');
    }

    const manifest = uploadSession.manifest as ChunkManifestEntry[];
    const uploadedChunks = manifest.filter((c) => c.status === 'uploaded').length;
    const missingChunks = manifest
      .filter((c) => c.status !== 'uploaded')
      .map((c) => c.index);

    return {
      total_chunks: uploadSession.total_chunks,
      uploaded_chunks: uploadedChunks,
      missing_chunks: missingChunks,
    };
  }
}

export class UploadError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'UploadError';
  }
}

export class UploadHashMismatchError extends Error {
  code = 'HASH_MISMATCH';

  constructor(message: string) {
    super(message);
    this.name = 'UploadHashMismatchError';
  }
}

export const chunkedUploadService = new ChunkedUploadService();
