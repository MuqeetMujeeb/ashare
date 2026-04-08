import { Router } from 'express';
import { z } from 'zod';
import { versionService, VersionError } from '../../services/collab/VersionService';
import { commentService, CommentError } from '../../services/collab/CommentService';
import { inviteService, InviteError } from '../../services/collab/InviteService';
import { projectService, ProjectError } from '../../services/project/ProjectService';
import { authMiddleware } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { checkEditorSeats } from '../../middleware/planLimits';
import { writeAuditLog } from '../../middleware/audit';
import { emailService } from '../../services/notify/EmailService';
import { AuditAction, ResourceType, ProjectRole } from '@ashare/types';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

// === Versions ===

const createVersionSchema = z.object({
  title: z.string().min(1).max(255),
  storage_key: z.string().min(1),
  size_bytes: z.number().int().positive(),
  duration_ms: z.number().int().nonnegative().optional(),
  session_id: z.string().uuid().optional(),
});

router.get(
  '/:id/versions',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.page_size as string) || 20;
      const result = await versionService.listVersions(req.params.id, page, pageSize);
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
  '/:id/versions',
  authMiddleware,
  validate(createVersionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = await projectService.verifyMembership(req.params.id, req.user!.sub);
      if (role === ProjectRole.REVIEWER) {
        res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Viewers cannot create versions' } });
        return;
      }

      const version = await versionService.createVersion(
        req.params.id, req.user!.sub, req.body.title,
        req.body.storage_key, req.body.size_bytes, req.body.duration_ms, req.body.session_id,
      );

      await writeAuditLog(
        req.user!.sub, AuditAction.VERSION_UPLOAD, ResourceType.VERSION,
        version.id, { project_id: req.params.id, title: req.body.title }, req,
      );

      res.status(201).json({ success: true, data: version });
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
  '/:id/versions/:versionId/approve',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = await projectService.verifyMembership(req.params.id, req.user!.sub);
      if (role !== ProjectRole.CREATOR) {
        res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only the project creator can approve versions' } });
        return;
      }

      const version = await versionService.approveVersion(req.params.versionId, req.user!.sub);

      await writeAuditLog(
        req.user!.sub, AuditAction.VERSION_APPROVE, ResourceType.VERSION,
        version.id, { project_id: req.params.id }, req,
      );

      res.json({ success: true, data: version });
    } catch (error) {
      if (error instanceof VersionError) {
        const status = error.code === 'NOT_FOUND' ? 404 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.post(
  '/:id/versions/:versionId/reject',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = await projectService.verifyMembership(req.params.id, req.user!.sub);
      if (role !== ProjectRole.CREATOR) {
        res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only the project creator can reject versions' } });
        return;
      }

      const reason = req.body.reason || '';
      const version = await versionService.rejectVersion(req.params.versionId, reason);

      await writeAuditLog(
        req.user!.sub, AuditAction.VERSION_REJECT, ResourceType.VERSION,
        version.id, { project_id: req.params.id, reason }, req,
      );

      res.json({ success: true, data: version });
    } catch (error) {
      if (error instanceof VersionError) {
        const status = error.code === 'NOT_FOUND' ? 404 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

// === Comments ===

const createCommentSchema = z.object({
  body: z.string().min(1).max(10000),
  version_id: z.string().uuid().optional(),
  clip_id: z.string().uuid().optional(),
  timecode_ms: z.number().int().nonnegative().optional(),
  parent_id: z.string().uuid().optional(),
});

router.get(
  '/:id/comments',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const result = await commentService.getComments(req.params.id, {
        versionId: req.query.version_id as string,
        clipId: req.query.clip_id as string,
        page: parseInt(req.query.page as string) || 1,
        pageSize: parseInt(req.query.page_size as string) || 50,
      });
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
  '/:id/comments',
  authMiddleware,
  validate(createCommentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      const comment = await commentService.createComment(
        req.params.id, req.user!.sub, req.body.body,
        req.body.version_id, req.body.clip_id, req.body.timecode_ms, req.body.parent_id,
      );

      await writeAuditLog(
        req.user!.sub, AuditAction.COMMENT_CREATE, ResourceType.COMMENT,
        comment.id, { project_id: req.params.id }, req,
      );

      res.status(201).json({ success: true, data: comment });
    } catch (error) {
      if (error instanceof ProjectError) {
        res.status(403).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.delete(
  '/:id/comments/:commentId',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await projectService.verifyMembership(req.params.id, req.user!.sub);
      await commentService.deleteComment(req.params.commentId, req.user!.sub);
      res.json({ success: true, data: { message: 'Comment deleted' } });
    } catch (error) {
      if (error instanceof CommentError) {
        const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'FORBIDDEN' ? 403 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

// === Invites ===

const createInviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(['editor', 'viewer']),
});

router.post(
  '/:id/invites',
  authMiddleware,
  checkEditorSeats(),
  validate(createInviteSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const role = await projectService.verifyMembership(req.params.id, req.user!.sub);
      if (role !== ProjectRole.CREATOR) {
        res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only the project creator can send invites' } });
        return;
      }

      const result = await inviteService.createInvite(
        req.params.id, req.body.email, req.body.role, req.user!.sub,
      );

      // Get project details for email
      const project = await projectService.getProject(req.params.id, req.user!.sub);

      // Send invite email
      await emailService.sendInviteEmail(
        req.body.email, req.user!.name, project.name, req.body.role, result.invite_token,
      );

      await writeAuditLog(
        req.user!.sub, AuditAction.MEMBER_INVITE, ResourceType.INVITE,
        result.invite_token, { project_id: req.params.id, email: req.body.email, role: req.body.role }, req,
      );

      res.status(201).json({ success: true, data: result });
    } catch (error) {
      if (error instanceof InviteError) {
        const status = error.code === 'ALREADY_MEMBER' ? 409 : error.code === 'INVITE_EXISTS' ? 409 : 400;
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

router.post(
  '/invites/:token/accept',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await inviteService.acceptInvite(req.params.token, req.user!.sub);

      await writeAuditLog(
        req.user!.sub, AuditAction.MEMBER_JOIN, ResourceType.INVITE,
        req.params.token, {}, req,
      );

      res.json({ success: true, data: { message: 'Invite accepted' } });
    } catch (error) {
      if (error instanceof InviteError) {
        const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'EXPIRED' ? 410 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

export default router;
