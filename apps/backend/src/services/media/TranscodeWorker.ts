import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { clips } from '../../db/schema';
import { StorageService } from './StorageService';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { writeFile, unlink, mkdtemp } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { PROXY_BITRATE, PROXY_RESOLUTION_HEIGHT } from '@ashare/constants';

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

export interface TranscodeJobData {
  clip_id: string;
  project_id: string;
}

export async function generateProxy(jobData: TranscodeJobData): Promise<void> {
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
  const proxyBucket = process.env.S3_PROXY_BUCKET || 'ashare-proxy';

  // Create temp directory for processing
  const tempDir = await mkdtemp(path.join(tmpdir(), 'ashare-proxy-'));
  const inputPath = path.join(tempDir, 'input.mp4');
  const outputPath = path.join(tempDir, 'proxy.mp4');

  try {
    // Download raw file
    const rawBuffer = await storageService.downloadBuffer(rawBucket, clip.storage_key);
    await writeFile(inputPath, rawBuffer);

    // Transcode to H.264 720p at 4Mbps
    await execFileAsync('ffmpeg', [
      '-i', inputPath,
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-b:v', `${PROXY_BITRATE}`,
      '-maxrate', `${PROXY_BITRATE * 1.5}`,
      '-bufsize', `${PROXY_BITRATE * 2}`,
      '-vf', `scale=-2:${PROXY_RESOLUTION_HEIGHT}`,
      '-c:a', 'aac',
      '-b:a', '128k',
      '-movflags', '+faststart',
      '-y',
      outputPath,
    ], { timeout: 600_000 }); // 10 minute timeout

    // Read output and upload to proxy bucket
    const { readFile } = await import('fs/promises');
    const proxyBuffer = await readFile(outputPath);
    const proxyKey = `proxy/${project_id}/${clip_id}_proxy.mp4`;

    await storageService.uploadBuffer(proxyBucket, proxyKey, proxyBuffer, 'video/mp4');

    // Update clip record
    await db
      .update(clips)
      .set({ proxy_key: proxyKey })
      .where(eq(clips.id, clip_id));

    console.info(`Proxy generated for clip ${clip_id}: ${proxyKey}`);
  } finally {
    // Cleanup temp files
    try {
      await unlink(inputPath);
      await unlink(outputPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}
