import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { EmailNotification, EmailTemplate } from '@ashare/types';

let transporterInstance: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporterInstance) {
    transporterInstance = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '1025', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    });
  }
  return transporterInstance;
}

const TEMPLATES: Record<string, { subject: string; html: (data: Record<string, unknown>) => string }> = {
  welcome: {
    subject: 'Welcome to Ashare!',
    html: (data) => `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #1a1a2e;">Welcome to Ashare, ${data.name}!</h1>
        <p>Your account has been created successfully. Start by creating your first project and inviting your editor.</p>
        <a href="${data.appUrl}/projects" style="display: inline-block; background: #6c5ce7; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">Get Started</a>
      </div>
    `,
  },
  invite: {
    subject: 'You\'ve been invited to a project on Ashare',
    html: (data) => `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #1a1a2e;">You're Invited!</h1>
        <p>${data.inviterName} has invited you to join <strong>${data.projectName}</strong> as a <strong>${data.role}</strong>.</p>
        <a href="${data.acceptUrl}" style="display: inline-block; background: #6c5ce7; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">Accept Invite</a>
        <p style="color: #666; font-size: 12px; margin-top: 24px;">This invite expires in 72 hours.</p>
      </div>
    `,
  },
  version_ready: {
    subject: 'New edit version ready for review',
    html: (data) => `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #1a1a2e;">New Version Ready</h1>
        <p>A new edit "<strong>${data.versionTitle}</strong>" has been uploaded to <strong>${data.projectName}</strong> and is ready for your review.</p>
        <a href="${data.reviewUrl}" style="display: inline-block; background: #6c5ce7; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">Review Now</a>
      </div>
    `,
  },
  payment_failed: {
    subject: 'Payment failed — action required',
    html: (data) => `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #e74c3c;">Payment Failed</h1>
        <p>We were unable to process your payment for the <strong>${data.plan}</strong> plan. Please update your payment method to avoid service interruption.</p>
        <p>You have <strong>7 days</strong> of read-only access before uploads are disabled.</p>
        <a href="${data.billingUrl}" style="display: inline-block; background: #e74c3c; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">Update Payment Method</a>
      </div>
    `,
  },
  storage_warning: {
    subject: 'Storage quota approaching limit',
    html: (data) => `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #f39c12;">Storage Warning</h1>
        <p>You've used <strong>${data.usagePercent}%</strong> of your storage quota (${data.usedFormatted} of ${data.quotaFormatted}).</p>
        <p>Consider upgrading your plan or removing unused footage.</p>
        <a href="${data.settingsUrl}" style="display: inline-block; background: #f39c12; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">Manage Storage</a>
      </div>
    `,
  },
  deletion_warning: {
    subject: 'Your assets are scheduled for deletion',
    html: (data) => `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #e74c3c;">Final Warning: Asset Deletion</h1>
        <p>Your account has been past due for 30 days. Your assets will be permanently deleted in <strong>7 days</strong> unless you update your payment method.</p>
        <a href="${data.billingUrl}" style="display: inline-block; background: #e74c3c; color: white; padding: 12px 24px; border-radius: 8px; text-decoration: none; margin-top: 16px;">Update Payment Now</a>
      </div>
    `,
  },
};

export class EmailService {
  async sendEmail(notification: EmailNotification): Promise<void> {
    const transporter = getTransporter();
    const template = TEMPLATES[notification.template];

    if (!template) {
      console.error(`Unknown email template: ${notification.template}`);
      return;
    }

    const emailFrom = process.env.EMAIL_FROM || 'noreply@ashare.io';

    try {
      await transporter.sendMail({
        from: emailFrom,
        to: notification.to,
        subject: notification.subject || template.subject,
        html: template.html(notification.data),
      });

      console.info(`Email sent to ${notification.to}: ${notification.template}`);
    } catch (error) {
      console.error(`Failed to send email to ${notification.to}:`, error);
      throw error;
    }
  }

  async sendWelcomeEmail(email: string, name: string): Promise<void> {
    await this.sendEmail({
      to: email,
      subject: 'Welcome to Ashare!',
      template: 'welcome',
      data: { name, appUrl: process.env.APP_URL || 'http://localhost:3000' },
    });
  }

  async sendInviteEmail(
    email: string,
    inviterName: string,
    projectName: string,
    role: string,
    token: string,
  ): Promise<void> {
    const appUrl = process.env.APP_URL || 'http://localhost:3000';
    await this.sendEmail({
      to: email,
      subject: `You've been invited to ${projectName} on Ashare`,
      template: 'invite',
      data: {
        inviterName,
        projectName,
        role,
        acceptUrl: `${appUrl}/invites/${token}/accept`,
      },
    });
  }

  async sendPaymentFailedEmail(email: string, plan: string): Promise<void> {
    await this.sendEmail({
      to: email,
      subject: 'Payment failed — action required',
      template: 'payment_failed',
      data: {
        plan,
        billingUrl: `${process.env.APP_URL || 'http://localhost:3000'}/settings/billing`,
      },
    });
  }
}

export const emailService = new EmailService();
