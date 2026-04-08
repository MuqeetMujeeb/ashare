import { Router } from 'express';
import { z } from 'zod';
import { authService, AuthError } from '../../services/auth/AuthService';
import { validate } from '../../middleware/validate';
import { authMiddleware } from '../../middleware/auth';
import { authRateLimit } from '../../middleware/rateLimit';
import { auditMiddleware, writeAuditLog } from '../../middleware/audit';
import { AuditAction, ResourceType } from '@ashare/types';
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@ashare/constants';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  name: z.string().min(1).max(255),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

router.post(
  '/register',
  authRateLimit,
  validate(registerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password, name } = req.body;
      const result = await authService.register(email, password, name);

      await writeAuditLog(result.user.id, AuditAction.USER_REGISTER, ResourceType.USER, result.user.id, { email }, req);

      res.status(201).json({ success: true, data: result });
    } catch (error) {
      if (error instanceof AuthError) {
        const status = error.code === 'EMAIL_EXISTS' ? 409 : 400;
        res.status(status).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.post(
  '/login',
  authRateLimit,
  validate(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);

      await writeAuditLog(result.user.id, AuditAction.USER_LOGIN, ResourceType.USER, result.user.id, { email }, req);

      res.json({ success: true, data: result });
    } catch (error) {
      if (error instanceof AuthError) {
        res.status(401).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.post(
  '/refresh',
  validate(refreshSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { refreshToken } = req.body;
      const result = await authService.refresh(refreshToken);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(401).json({
        success: false,
        error: { code: 'REFRESH_FAILED', message: error instanceof Error ? error.message : 'Token refresh failed' },
      });
    }
  },
);

router.post(
  '/logout',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const refreshToken = req.body.refreshToken || '';
      await authService.logout(req.user!.sub, refreshToken);

      await writeAuditLog(req.user!.sub, AuditAction.USER_LOGOUT, ResourceType.USER, req.user!.sub, {}, req);

      res.json({ success: true, data: { message: 'Logged out successfully' } });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
