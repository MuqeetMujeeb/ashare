import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { clips } from '../../db/schema';
import { StorageService } from './StorageService';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, unlink, mkdtemp } from 'fs/promises';
import { readFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { THUMBNAIL_TIMESTAMP_MS } from '@ashare/constants';

const execFileAsync = promisify(execFile);

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

const storageService = new StorageService();

export interface ThumbnailJobData {
  clip_id: string;
  project_id: string;
}

export async function generateThumbnail(jobData: ThumbnailJobData): Promise<void> {
  const db = getDb();
  const { clip_id, project_id } = jobData;

  const [clip] = await db
    .select()
    .from(clips)
    .where(eq(clips.id, clip_id))
    .limit(1);

  if (!clip || !clip.storage_key) {
    throw new Error(`Clip ${clip_id} not found or has no storage key`);
  }

  const rawBucket = process.env.S3_RAW_BUCKET || 'ashare-raw';
  const thumbsBucket = process.env.S3_THUMBS_BUCKET || 'ashare-thumbs';

  const tempDir = await mkdtemp(path.join(tmpdir(), 'ashare-thumb-'));
  const inputPath = path.join(tempDir, 'input.mp4');
  const outputPath = path.join(tempDir, 'thumbnail.jpg');

  try {
    // Download raw file
    const rawBuffer = await storageService.downloadBuffer(rawBucket, clip.storage_key);
    await writeFile(inputPath, rawBuffer);

    // Extract frame at 1 second
    const timestampSeconds = THUMBNAIL_TIMESTAMP_MS / 1000;
    await execFileAsync('ffmpeg', [
      '-i', inputPath,
      '-ss', timestampSeconds.toString(),
      '-frames:v', '1',
      '-q:v', '2',
      '-vf', 'scale=640:-2',
      '-y',
      outputPath,
    ], { timeout: 60_000 });

    const thumbBuffer = await readFile(outputPath);
    const thumbnailKey = `thumbs/${project_id}/${clip_id}.jpg`;

    await storageService.uploadBuffer(thumbsBucket, thumbnailKey, thumbBuffer, 'image/jpeg');

    await db
      .update(clips)
      .set({ thumbnail_key: thumbnailKey })
      .where(eq(clips.id, clip_id));

    console.info(`Thumbnail generated for clip ${clip_id}: ${thumbnailKey}`);
  } finally {
    try {
      await unlink(inputPath);
      await unlink(outputPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}
