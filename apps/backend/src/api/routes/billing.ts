import { Router } from 'express';
import { z } from 'zod';
import { stripeService, BillingError } from '../../services/billing/StripeService';
import { handleStripeWebhook } from '../../services/billing/WebhookHandler';
import { authMiddleware } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { writeAuditLog } from '../../middleware/audit';
import { AuditAction, ResourceType } from '@ashare/types';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

const checkoutSchema = z.object({
  plan: z.enum(['creator', 'pro', 'team']),
  billing_cycle: z.enum(['monthly', 'annual']),
});

router.post(
  '/checkout',
  authMiddleware,
  validate(checkoutSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const url = await stripeService.createCheckoutSession(
        req.user!.sub, req.user!.email, req.user!.name,
        req.body.plan, req.body.billing_cycle,
      );

      await writeAuditLog(
        req.user!.sub, AuditAction.PLAN_UPGRADE, ResourceType.SUBSCRIPTION,
        req.user!.sub, { plan: req.body.plan, billing_cycle: req.body.billing_cycle }, req,
      );

      res.json({ success: true, data: { checkout_url: url } });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/portal',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const url = await stripeService.createPortalSession(req.user!.sub);
      res.json({ success: true, data: { portal_url: url } });
    } catch (error) {
      if (error instanceof BillingError) {
        res.status(400).json({ success: false, error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  },
);

router.get(
  '/subscription',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await stripeService.getSubscription(req.user!.sub);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  },
);

// Stripe webhook endpoint — must use raw body, not JSON parsed
router.post(
  '/webhook',
  handleStripeWebhook,
);

export default router;
