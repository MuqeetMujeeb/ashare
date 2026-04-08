import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { assembleClip } from '../services/upload/AssemblyWorker';
import type { AssemblyJobData } from '../services/upload/AssemblyWorker';
import { QUEUE_NAMES, KAFKA_TOPICS } from '@ashare/constants';
import { publishKafkaEvent } from '../services/notify/KafkaConsumer';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { clips } from '../db/schema';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

export function createAssembleClipWorker(): Worker {
  const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker<AssemblyJobData>(
    QUEUE_NAMES.ASSEMBLE_CLIP,
    async (job) => {
      console.info(`Processing assemble-clip job ${job.id}: clip=${job.data.clip_id}`);

      await assembleClip(job.data);

      // After assembly, enqueue proxy and thumbnail generation
      const proxyQueue = new Queue(QUEUE_NAMES.GENERATE_PROXY, { connection: connection.duplicate() });
      const thumbQueue = new Queue(QUEUE_NAMES.GENERATE_THUMBNAIL, { connection: connection.duplicate() });

      const db = getDb();
      const [clip] = await db
        .select()
        .from(clips)
        .where(eq(clips.id, job.data.clip_id))
        .limit(1);

      if (clip) {
        await proxyQueue.add('generate-proxy', {
          clip_id: clip.id,
          project_id: clip.project_id,
        });

        await thumbQueue.add('generate-thumbnail', {
          clip_id: clip.id,
          project_id: clip.project_id,
        });

        // Publish clip ready event to Kafka
        await publishKafkaEvent(KAFKA_TOPICS.CLIP_READY, {
          clip_id: clip.id,
          project_id: clip.project_id,
          session_id: clip.session_id,
          clip_metadata: {
            filename: clip.filename,
            storage_key: clip.storage_key,
            size_bytes: clip.size_bytes,
            duration_ms: clip.duration_ms,
            resolution_width: clip.resolution_width,
            resolution_height: clip.resolution_height,
            sha256_hash: clip.sha256_hash,
          },
        });
      }

      await proxyQueue.close();
      await thumbQueue.close();

      console.info(`Assemble-clip job ${job.id} completed`);
    },
    {
      connection,
      concurrency: 2,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    },
  );

  worker.on('failed', (job, err) => {
    console.error(`Assemble-clip job ${job?.id} failed:`, err.message);
  });

  return worker;
}
