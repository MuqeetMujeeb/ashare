import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { createServer } from 'http';
import type { Request, Response, NextFunction } from 'express';

// Routes
import authRoutes from './api/routes/auth';
import uploadRoutes from './api/routes/upload';
import projectRoutes from './api/routes/projects';
import collabRoutes from './api/routes/collab';
import billingRoutes from './api/routes/billing';
import adminRoutes from './api/routes/admin';

// Middleware
import { generalRateLimit } from './middleware/rateLimit';

// Services
import { wsGateway } from './services/notify/WebSocketGateway';
import { startUsageMeteringCron } from './services/billing/UsageMeteringCron';

// Workers
import { createAssembleClipWorker } from './workers/assembleClip';
import { createGenerateProxyWorker } from './workers/generateProxy';
import { createGenerateThumbnailWorker } from './workers/generateThumbnail';
import { createSendNotificationWorker } from './workers/sendNotification';

const app = express();

// === Security ===
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

// === CORS ===
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:8081')
  .split(',')
  .map((o) => o.trim());

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  maxAge: 86400,
}));

// === Stripe webhook needs raw body — must come BEFORE json() ===
app.use('/api/v1/billing/webhook', express.raw({ type: 'application/json' }));

// === Body parsing ===
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// === Compression ===
app.use(compression());

// === Logging ===
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// === Rate limiting ===
app.use(generalRateLimit);

// === Health check ===
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.APP_VERSION || '0.1.0',
  });
});

app.get('/api/v1/health', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'ashare-api',
    version: process.env.APP_VERSION || '0.1.0',
  });
});

// === API Routes ===
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/upload', uploadRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/v1/projects', collabRoutes); // Nested under projects: /:id/versions, /:id/comments, /:id/invites
app.use('/api/v1/billing', billingRoutes);
app.use('/api/v1/admin', adminRoutes);

// === 404 handler ===
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'The requested endpoint does not exist' },
  });
});

// === Global error handler ===
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);

  const statusCode = 'statusCode' in err ? (err as Error & { statusCode: number }).statusCode : 500;

  res.status(statusCode).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: process.env.NODE_ENV === 'production' ? 'An unexpected error occurred' : err.message,
      ...(process.env.NODE_ENV !== 'production' && { stack: err.stack }),
    },
  });
});

// === Bootstrap ===
const PORT = parseInt(process.env.PORT || '4000', 10);
const httpServer = createServer(app);

async function bootstrap(): Promise<void> {
  // Initialize WebSocket gateway
  wsGateway.initialize(httpServer);

  // Start BullMQ workers
  const enableWorkers = process.env.ENABLE_WORKERS !== 'false';
  if (enableWorkers) {
    createAssembleClipWorker();
    createGenerateProxyWorker();
    createGenerateThumbnailWorker();
    createSendNotificationWorker();
    console.info('BullMQ workers started');
  }

  // Start usage metering cron
  const enableCron = process.env.ENABLE_CRON !== 'false';
  if (enableCron) {
    startUsageMeteringCron();
  }

  // Start Kafka consumer
  const enableKafka = process.env.ENABLE_KAFKA === 'true';
  if (enableKafka) {
    const { startKafkaConsumer } = await import('./services/notify/KafkaConsumer');
    await startKafkaConsumer();
  }

  httpServer.listen(PORT, () => {
    console.info(`🚀 Ashare API server running on http://localhost:${PORT}`);
    console.info(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    console.info(`   Workers: ${enableWorkers ? 'enabled' : 'disabled'}`);
    console.info(`   Cron: ${enableCron ? 'enabled' : 'disabled'}`);
    console.info(`   Kafka: ${enableKafka ? 'enabled' : 'disabled'}`);
  });
}

// Graceful shutdown
async function shutdown(signal: string): Promise<void> {
  console.info(`Received ${signal}, shutting down gracefully...`);

  httpServer.close(() => {
    console.info('HTTP server closed');
    process.exit(0);
  });

  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 30_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

bootstrap().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

export { app, httpServer };
