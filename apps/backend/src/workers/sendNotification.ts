import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { emailService } from '../services/notify/EmailService';
import { QUEUE_NAMES } from '@ashare/constants';
import type { EmailNotification } from '@ashare/types';

export function createSendNotificationWorker(): Worker {
  const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
  });

  const worker = new Worker<EmailNotification>(
    QUEUE_NAMES.SEND_NOTIFICATION,
    async (job) => {
      console.info(`Processing send-notification job ${job.id}: to=${job.data.to}, template=${job.data.template}`);
      await emailService.sendEmail(job.data);
      console.info(`Send-notification job ${job.id} completed`);
    },
    {
      connection,
      concurrency: 5,
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 500 },
    },
  );

  worker.on('failed', (job, err) => {
    console.error(`Send-notification job ${job?.id} failed:`, err.message);
  });

  return worker;
}
