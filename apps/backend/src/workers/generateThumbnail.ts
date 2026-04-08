import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { generateThumbnail } from '../services/media/ThumbnailService';
import type { ThumbnailJobData } from '../services/media/ThumbnailService';
import { QUEUE_NAMES } from '@ashare/constants';

export function createGenerateThumbnailWorker(): Worker {
  const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker<ThumbnailJobData>(
    QUEUE_NAMES.GENERATE_THUMBNAIL,
    async (job) => {
      console.info(`Processing generate-thumbnail job ${job.id}: clip=${job.data.clip_id}`);
      await generateThumbnail(job.data);
      console.info(`Generate-thumbnail job ${job.id} completed`);
    },
    {
      connection,
      concurrency: 2,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    },
  );

  worker.on('failed', (job, err) => {
    console.error(`Generate-thumbnail job ${job?.id} failed:`, err.message);
  });

  return worker;
}
