import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { generateProxy } from '../services/media/TranscodeWorker';
import type { TranscodeJobData } from '../services/media/TranscodeWorker';
import { QUEUE_NAMES } from '@ashare/constants';

export function createGenerateProxyWorker(): Worker {
  const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker<TranscodeJobData>(
    QUEUE_NAMES.GENERATE_PROXY,
    async (job) => {
      console.info(`Processing generate-proxy job ${job.id}: clip=${job.data.clip_id}`);
      await generateProxy(job.data);
      console.info(`Generate-proxy job ${job.id} completed`);
    },
    {
      connection,
      concurrency: 1,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 500 },
    },
  );

  worker.on('failed', (job, err) => {
    console.error(`Generate-proxy job ${job?.id} failed:`, err.message);
  });

  return worker;
}
