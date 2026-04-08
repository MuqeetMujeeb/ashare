import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { clips, uploadSessions } from '../../db/schema';
import { StorageService } from '../media/StorageService';
import type { ChunkManifestEntry } from '@ashare/types';
import { createHash } from 'crypto';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const sql = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(sql);
  }
  return dbInstance;
}

const storageService = new StorageService();

export interface AssemblyJobData {
  upload_session_id: string;
  clip_id: string;
}

export async function assembleClip(jobData: AssemblyJobData): Promise<void> {
  const db = getDb();
  const { upload_session_id, clip_id } = jobData;

  try {
    // Fetch upload session and its manifest
    const [uploadSession] = await db
      .select()
      .from(uploadSessions)
      .where(eq(uploadSessions.id, upload_session_id))
      .limit(1);

    if (!uploadSession) {
      throw new Error(`Upload session ${upload_session_id} not found`);
    }

    const [clip] = await db
      .select()
      .from(clips)
      .where(eq(clips.id, clip_id))
      .limit(1);

    if (!clip) {
      throw new Error(`Clip ${clip_id} not found`);
    }

    const manifest = uploadSession.manifest as ChunkManifestEntry[];
    const rawBucket = process.env.S3_RAW_BUCKET || 'ashare-raw';

    // Download all chunks in order and concatenate
    const chunkBuffers: Buffer[] = [];
    const assemblyHash = createHash('sha256');

    for (const entry of manifest.sort((a, b) => a.index - b.index)) {
      const chunkData = await storageService.downloadBuffer(rawBucket, entry.key);
      chunkBuffers.push(chunkData);
      assemblyHash.update(chunkData);
    }

    const assembledBuffer = Buffer.concat(chunkBuffers);
    const finalHash = assemblyHash.digest('hex');

    // Upload assembled file to raw storage
    const storageKey = `raw/${clip.project_id}/${clip.session_id}/${clip_id}.mp4`;
    await storageService.uploadBuffer(rawBucket, storageKey, assembledBuffer);

    // Update clip record
    await db
      .update(clips)
      .set({
        status: 'ready',
        storage_key: storageKey,
        sha256_hash: finalHash,
        size_bytes: assembledBuffer.length,
      })
      .where(eq(clips.id, clip_id));

    // Clean up individual chunks from S3
    for (const entry of manifest) {
      try {
        await storageService.deleteObject(rawBucket, entry.key);
      } catch (cleanupErr) {
        console.error(`Failed to cleanup chunk ${entry.key}:`, cleanupErr);
      }
    }

    console.info(`Clip ${clip_id} assembled successfully: ${storageKey} (${assembledBuffer.length} bytes)`);
  } catch (error) {
    console.error(`Assembly failed for clip ${clip_id}:`, error);

    // Mark clip as failed
    await db
      .update(clips)
      .set({ status: 'failed' })
      .where(eq(clips.id, clip_id));

    throw error;
  }
}
