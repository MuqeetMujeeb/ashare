import rateLimit from 'express-rate-limit';
import {
  RATE_LIMIT_UNAUTHENTICATED,
  RATE_LIMIT_AUTHENTICATED,
  RATE_LIMIT_UPLOAD_INITIATION,
} from '@ashare/constants';
import type { Request } from 'express';

function getKeyGenerator(req: Request): string {
  if (req.user) {
    return `auth:${req.user.sub}`;
  }
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip || 'unknown';
  return `anon:${ip}`;
}

export const generalRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: (req: Request) => {
    return req.user ? RATE_LIMIT_AUTHENTICATED : RATE_LIMIT_UNAUTHENTICATED;
  },
  keyGenerator: getKeyGenerator,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests, please try again later',
    },
  },
});

export const uploadRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: RATE_LIMIT_UPLOAD_INITIATION,
  keyGenerator: (req: Request) => {
    return req.user ? `upload:${req.user.sub}` : `upload:${req.ip || 'unknown'}`;
  },
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'UPLOAD_RATE_LIMITED',
      message: 'Too many upload session initiations, please try again later',
    },
  },
});

export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20,
  keyGenerator: (req: Request) => {
    const forwarded = req.headers['x-forwarded-for'];
    const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip || 'unknown';
    return `auth:${ip}`;
  },
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication attempts, please try again later',
    },
  },
});
