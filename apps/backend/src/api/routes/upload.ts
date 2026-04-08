import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { chunkedUploadService, UploadError, UploadHashMismatchError } from '../../services/upload/ChunkedUploadService';
import { authMiddleware } from '../../middleware/auth';
import { uploadRateLimit } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { checkStorageQuota } from '../../middleware/planLimits';
import { writeAuditLog } from '../../middleware/audit';
import { AuditAction, ResourceType } from '@ashare/types';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { QUEUE_NAMES } from '@ashare/constants';
import type { Request, Response, NextFunction } from 'express';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

const createSessionSchema = z.object({
  project_id: z.string().uuid(),
  session_id: z.string().uuid(),
  filename: z.string().min(1).max(255),
  total_chunks: z.number().int().positive(),
  file_size: z.number().int().positive(),
  codec: z.string().min(1),
  resolution_width: z.number().int().positive(),
  resolution_height: z.number().int().positive(),
  fps: z.number().int().positive(),
});

const finalizeSchema = z.object({
  upload_session_id: z.string().uuid(),
});

router.post(
  '/session',
  authMiddleware,
  uploadRateLimit,
  checkStorageQuota(),
  validate(createSessionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await chunkedUploadService.createUploadSession(req.body, req.user!.sub);

      await writeAuditLog(
        req.user!.sub, AuditAction.UPLOAD_START, ResourceType.UPLOAD_SESSION,
        result.upload_session_id, { project_id: req.body.project_id, filename: req.body.filename }, req,
      );

      res.status(201).json({ success: true, data: result });
    } catch (error) {
      if (error instanceof UploadError) {
        res.status(400).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.put(
  '/chunk',
  authMiddleware,
  upload.single('chunk'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const uploadSessionId = req.body.upload_session_id;
      const chunkIndex = parseInt(req.body.chunk_index, 10);
      const chunkHash = req.body.chunk_hash;

      if (!uploadSessionId || isNaN(chunkIndex) || !chunkHash) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Missing upload_session_id, chunk_index, or chunk_hash' },
        });
        return;
      }

      if (!req.file) {
        res.status(400).json({
          success: false,
          error: { code: 'MISSING_CHUNK', message: 'No chunk data provided' },
        });
        return;
      }

      const result = await chunkedUploadService.uploadChunk(
        uploadSessionId,
        chunkIndex,
        chunkHash,
        req.file.buffer,
      );

      res.json({ success: true, data: result });
    } catch (error) {
      if (error instanceof UploadHashMismatchError) {
        res.status(409).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      if (error instanceof UploadError) {
        res.status(400).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.post(
  '/finalize',
  authMiddleware,
  validate(finalizeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await chunkedUploadService.finalizeUpload(req.body.upload_session_id);

      // Enqueue assembly job
      const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
        maxRetriesPerRequest: null,
      });
      const assemblyQueue = new Queue(QUEUE_NAMES.ASSEMBLE_CLIP, { connection });

      await assemblyQueue.add('assemble-clip', {
        upload_session_id: req.body.upload_session_id,
        clip_id: result.clip_id,
      });

      await assemblyQueue.close();
      await connection.quit();

      await writeAuditLog(
        req.user!.sub, AuditAction.UPLOAD_FINALIZE, ResourceType.CLIP,
        result.clip_id, { upload_session_id: req.body.upload_session_id }, req,
      );

      res.json({ success: true, data: result });
    } catch (error) {
      if (error instanceof UploadError) {
        res.status(400).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.get(
  '/status/:upload_session_id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await chunkedUploadService.getUploadStatus(req.params.upload_session_id);
      res.json({ success: true, data: result });
    } catch (error) {
      if (error instanceof UploadError) {
        res.status(404).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

export default router;
