import { Router } from 'express';
import { z } from 'zod';
import { projectService, ProjectError } from '../../services/project/ProjectService';
import { sessionService } from '../../services/project/SessionService';
import { clipService, ClipError } from '../../services/project/ClipService';
import { authMiddleware } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { checkProjectLimit } from '../../middleware/planLimits';
import { writeAuditLog } from '../../middleware/audit';
import { AuditAction, ResourceType } from '@ashare/types';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

const createProjectSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
});

const createSessionSchema = z.object({
  title: z.string().min(1).max(255),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().positive().max(100).default(20),
});

// === Projects ===

router.get(
  '/',
  authMiddleware,
  validate(paginationSchema, 'query'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, page_size } = req.query as unknown as { page: number; page_size: number };
      const result = await projectService.listProjects(req.user!.sub, page, page_size);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/',
  authMiddleware,
  checkProjectLimit(),
  validate(createProjectSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const project = await projectService.createProject(req.user!.sub, req.body.name, req.body.description);

      await writeAuditLog(
        req.user!.sub, AuditAction.PROJECT_CREATE, ResourceType.PROJECT,
        project.id, { name: req.body.name }, req,
      );

      res.status(201).json({ success: true, data: project });
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const project = await projectService.getProject(req.params.id, req.user!.sub);
      res.json({ success: true, data: project });
    } catch (error) {
      if (error instanceof ProjectError) {
        const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'FORBIDDEN' ? 403 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

// === Sessions (nested under project) ===

router.get(
  '/:id/sessions',
  authMiddleware,
  validate(paginationSchema, 'query'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const { page, page_size } = req.query as unknown as { page: number; page_size: number };
      const result = await sessionService.listSessions(req.params.id, page, page_size);
      res.json({ success: true, data: result });
    } catch (error) {
      if (error instanceof ProjectError) {
        res.status(403).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.post(
  '/:id/sessions',
  authMiddleware,
  validate(createSessionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = await projectService.verifyMembership(req.params.id, req.user!.sub);

      if (role !== 'creator' && role !== 'editor') {
        res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Viewers cannot create recording sessions' },
        });
        return;
      }

      const session = await sessionService.createSession(req.params.id, req.user!.sub, req.body.title);

      await writeAuditLog(
        req.user!.sub, AuditAction.SESSION_CREATE, ResourceType.SESSION,
        session.id, { project_id: req.params.id, title: req.body.title }, req,
      );

      res.status(201).json({ success: true, data: session });
    } catch (error) {
      if (error instanceof ProjectError) {
        res.status(403).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

// === Clips (nested under session) ===

router.get(
  '/:id/sessions/:sessionId/clips',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const clips = await clipService.getSessionClips(req.params.id, req.params.sessionId);
      res.json({ success: true, data: clips });
    } catch (error) {
      if (error instanceof ProjectError) {
        res.status(403).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.get(
  '/:id/clips/:clipId/download',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const url = await clipService.getClipDownloadUrl(req.params.clipId, req.user!.sub);
      res.json({ success: true, data: { download_url: url } });
    } catch (error) {
      if (error instanceof ClipError) {
        const status = error.code === 'NOT_FOUND' ? 404 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      if (error instanceof ProjectError) {
        res.status(403).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

// === Manifest (for desktop sync) ===

router.get(
  '/:id/manifest',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const manifest = await clipService.getProjectManifest(req.params.id);
      res.json({ success: true, data: manifest });
    } catch (error) {
      if (error instanceof ProjectError) {
        res.status(403).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      if (error instanceof ClipError) {
        res.status(404).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

export default router;
