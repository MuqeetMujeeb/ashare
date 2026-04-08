import type { Request, Response, NextFunction } from 'express';

export function adminAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    });
    return;
  }

  // Check for admin role from JWT claims
  if (req.user.role !== 'admin') {
    res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Admin access required' },
    });
    return;
  }

  // Optionally restrict to admin email domain
  const adminEmailDomain = process.env.ADMIN_EMAIL_DOMAIN;
  if (adminEmailDomain && !req.user.email.endsWith(`@${adminEmailDomain}`)) {
    res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Access restricted to internal accounts' },
    });
    return;
  }

  next();
}
