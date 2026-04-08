import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { wsGateway } from './WebSocketGateway';
import { KAFKA_TOPICS } from '@ashare/constants';
import { WsEventType } from '@ashare/types';
import type { KafkaClipReadyEvent, WsMessage, ClipReadyPayload } from '@ashare/types';

let consumer: Consumer | null = null;

export async function startKafkaConsumer(): Promise<void> {
  const brokers = (process.env.KAFKA_BROKERS || 'localhost:9092').split(',');

  const kafka = new Kafka({
    clientId: 'ashare-notify-service',
    brokers,
    retry: { retries: 5, initialRetryTime: 300 },
  });

  consumer = kafka.consumer({ groupId: 'ashare-notify-group' });

  await consumer.connect();
  console.info('Kafka consumer connected');

  await consumer.subscribe({ topic: KAFKA_TOPICS.CLIP_READY, fromBeginning: false });
  await consumer.subscribe({ topic: KAFKA_TOPICS.UPLOAD_PROGRESS, fromBeginning: false });

  await consumer.run({
    eachMessage: async (payload: EachMessagePayload) => {
      const { topic, message } = payload;

      if (!message.value) return;

      try {
        const data = JSON.parse(message.value.toString());

        switch (topic) {
          case KAFKA_TOPICS.CLIP_READY:
            handleClipReady(data as KafkaClipReadyEvent);
            break;

          case KAFKA_TOPICS.UPLOAD_PROGRESS:
            handleUploadProgress(data);
            break;

          default:
            console.info(`Unhandled Kafka topic: ${topic}`);
        }
      } catch (error) {
        console.error(`Error processing Kafka message on topic ${topic}:`, error);
      }
    },
  });

  console.info('Kafka consumer running');
}

function handleClipReady(event: KafkaClipReadyEvent): void {
  const wsMessage: WsMessage<ClipReadyPayload> = {
    type: WsEventType.CLIP_READY,
    payload: {
      clip_id: event.clip_id,
      project_id: event.project_id,
      session_id: event.session_id,
      clip_metadata: event.clip_metadata,
    },
    timestamp: new Date().toISOString(),
  };

  wsGateway.broadcastToProject(event.project_id, wsMessage);
  console.info(`Clip ready event broadcast to project ${event.project_id}: clip ${event.clip_id}`);
}

function handleUploadProgress(data: { project_id: string; upload_session_id: string; uploaded_chunks: number; total_chunks: number }): void {
  const wsMessage: WsMessage = {
    type: WsEventType.UPLOAD_PROGRESS,
    payload: {
      upload_session_id: data.upload_session_id,
      uploaded_chunks: data.uploaded_chunks,
      total_chunks: data.total_chunks,
      percentage: Math.round((data.uploaded_chunks / data.total_chunks) * 100),
    },
    timestamp: new Date().toISOString(),
  };

  wsGateway.broadcastToProject(data.project_id, wsMessage);
}

export async function stopKafkaConsumer(): Promise<void> {
  if (consumer) {
    await consumer.disconnect();
    console.info('Kafka consumer disconnected');
  }
}

export async function publishKafkaEvent(topic: string, data: unknown): Promise<void> {
  const brokers = (process.env.KAFKA_BROKERS || 'localhost:9092').split(',');

  const kafka = new Kafka({
    clientId: 'ashare-backend',
    brokers,
  });

  const producer = kafka.producer();
  await producer.connect();

  await producer.send({
    topic,
    messages: [{ value: JSON.stringify(data) }],
  });

  await producer.disconnect();
}
