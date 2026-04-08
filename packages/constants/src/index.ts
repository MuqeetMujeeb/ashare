import type { PlanLimitConfig } from '@ashare/types';
import { UserPlan, PermissionLevel, ProjectRole } from '@ashare/types';

// ─── Chunk Configuration ─────────────────────────────────────────────────────

export const CHUNK_SIZE_BYTES = 5_242_880; // 5 MB
export const MAX_CONCURRENT_UPLOADS = 4;
export const UPLOAD_RETRY_INITIAL_MS = 2_000;
export const UPLOAD_RETRY_MAX_MS = 300_000; // 5 minutes
export const UPLOAD_RETRY_MAX_ATTEMPTS = 20;

// ─── JWT Configuration ───────────────────────────────────────────────────────

export const ACCESS_TOKEN_EXPIRY = '15m';
export const REFRESH_TOKEN_EXPIRY_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const PRESIGNED_URL_TTL_SECONDS = 900; // 15 minutes

// ─── Rate Limiting ───────────────────────────────────────────────────────────

export const RATE_LIMIT_UNAUTHENTICATED = 100; // per minute
export const RATE_LIMIT_AUTHENTICATED = 1000; // per minute
export const RATE_LIMIT_UPLOAD_INITIATION = 10; // per minute

// ─── Grace Period ────────────────────────────────────────────────────────────

export const PAST_DUE_READ_ONLY_DAYS = 7;
export const PAST_DUE_DELETION_WARNING_DAYS = 30;
export const DELETION_FINAL_WARNING_DAYS = 7;

// ─── Plan Limits ─────────────────────────────────────────────────────────────

export const PLAN_LIMITS: Record<UserPlan, PlanLimitConfig> = {
  [UserPlan.FREE]: {
    storage_quota_bytes: 50 * 1024 * 1024 * 1024, // 50 GB
    max_projects: 1,
    editor_seats: 1,
    max_resolution: '1080p',
    publish_integrations: [],
    version_history_days: 7,
  },
  [UserPlan.CREATOR]: {
    storage_quota_bytes: 500 * 1024 * 1024 * 1024, // 500 GB
    max_projects: 5,
    editor_seats: 2,
    max_resolution: '4k_60fps',
    publish_integrations: ['youtube'],
    version_history_days: 30,
  },
  [UserPlan.PRO]: {
    storage_quota_bytes: 2 * 1024 * 1024 * 1024 * 1024, // 2 TB
    max_projects: -1,
    editor_seats: 5,
    max_resolution: '4k_prores',
    publish_integrations: ['youtube', 'tiktok', 'instagram'],
    version_history_days: 90,
  },
  [UserPlan.TEAM]: {
    storage_quota_bytes: 10 * 1024 * 1024 * 1024 * 1024, // 10 TB
    max_projects: -1,
    editor_seats: 20,
    max_resolution: '4k_prores',
    publish_integrations: ['youtube', 'tiktok', 'instagram', 'api'],
    version_history_days: -1,
  },
};

// ─── API Routes ──────────────────────────────────────────────────────────────

export const API_BASE = '/api/v1';

export const API_ROUTES = {
  // Auth
  AUTH_REGISTER: `${API_BASE}/auth/register`,
  AUTH_LOGIN: `${API_BASE}/auth/login`,
  AUTH_REFRESH: `${API_BASE}/auth/refresh`,
  AUTH_LOGOUT: `${API_BASE}/auth/logout`,

  // Upload
  UPLOAD_SESSION: `${API_BASE}/upload/session`,
  UPLOAD_CHUNK: `${API_BASE}/upload/chunk`,
  UPLOAD_FINALIZE: `${API_BASE}/upload/finalize`,
  UPLOAD_STATUS: (id: string) => `${API_BASE}/upload/status/${id}`,

  // Projects
  PROJECTS: `${API_BASE}/projects`,
  PROJECT: (id: string) => `${API_BASE}/projects/${id}`,
  PROJECT_SESSIONS: (id: string) => `${API_BASE}/projects/${id}/sessions`,
  PROJECT_SESSION_CLIPS: (projectId: string, sessionId: string) =>
    `${API_BASE}/projects/${projectId}/sessions/${sessionId}/clips`,
  PROJECT_MANIFEST: (id: string) => `${API_BASE}/projects/${id}/manifest`,
  CLIP_DOWNLOAD: (id: string) => `${API_BASE}/clips/${id}/download-url`,

  // Collaboration
  PROJECT_INVITE: (id: string) => `${API_BASE}/projects/${id}/invite`,
  INVITE_ACCEPT: (token: string) => `${API_BASE}/invites/${token}/accept`,
  PROJECT_VERSIONS: (id: string) => `${API_BASE}/projects/${id}/versions`,
  VERSION_APPROVE: (id: string) => `${API_BASE}/versions/${id}/approve`,
  VERSION_REJECT: (id: string) => `${API_BASE}/versions/${id}/reject`,
  COMMENTS: `${API_BASE}/comments`,

  // Billing
  BILLING_CHECKOUT: `${API_BASE}/billing/checkout`,
  BILLING_PORTAL: `${API_BASE}/billing/portal`,
  BILLING_WEBHOOK: `${API_BASE}/billing/webhook`,
  BILLING_SUBSCRIPTION: `${API_BASE}/billing/subscription`,

  // Admin
  ADMIN_DASHBOARD: `${API_BASE}/internal/admin/dashboard`,
  ADMIN_USERS: `${API_BASE}/internal/admin/users`,
  ADMIN_USER: (id: string) => `${API_BASE}/internal/admin/users/${id}`,
  ADMIN_SUBSCRIPTIONS: `${API_BASE}/internal/admin/subscriptions`,
  ADMIN_STORAGE: `${API_BASE}/internal/admin/storage`,
  ADMIN_UPLOAD_HEALTH: `${API_BASE}/internal/admin/upload-health`,
  ADMIN_FEATURE_FLAGS: `${API_BASE}/internal/admin/feature-flags`,
  ADMIN_FEATURE_FLAG: (id: string) => `${API_BASE}/internal/admin/feature-flags/${id}`,
  ADMIN_AUDIT_LOG: `${API_BASE}/internal/admin/audit-log`,

  // Health
  HEALTH: '/health',

  // WebSocket
  WS: '/ws',
} as const;

// ─── Permission Levels by Role ───────────────────────────────────────────────

export const ROLE_PERMISSIONS: Record<ProjectRole, PermissionLevel> = {
  [ProjectRole.CREATOR]: PermissionLevel.OWNER,
  [ProjectRole.EDITOR]: PermissionLevel.WRITE,
  [ProjectRole.REVIEWER]: PermissionLevel.COMMENT,
};

// ─── S3 Key Prefixes ─────────────────────────────────────────────────────────

export const S3_PREFIXES = {
  RAW: 'raw',
  PROXY: 'proxy',
  THUMBS: 'thumbs',
  CHUNKS: 'chunks',
  VERSIONS: 'versions',
} as const;

// ─── Kafka Topics ────────────────────────────────────────────────────────────

export const KAFKA_TOPICS = {
  CLIP_READY: 'clip.ready',
  UPLOAD_PROGRESS: 'upload.progress',
  SESSION_STATUS: 'session.status',
  NOTIFICATION: 'notification',
} as const;

// ─── BullMQ Queue Names ─────────────────────────────────────────────────────

export const QUEUE_NAMES = {
  ASSEMBLE_CLIP: 'assemble-clip',
  GENERATE_PROXY: 'generate-proxy',
  GENERATE_THUMBNAIL: 'generate-thumbnail',
  SEND_NOTIFICATION: 'send-notification',
  PUBLISH_VIDEO: 'publish-video',
} as const;

// ─── Misc Constants ──────────────────────────────────────────────────────────

export const MAX_FILENAME_LENGTH = 255;
export const INVITE_EXPIRY_HOURS = 72;
export const PROXY_BITRATE = 4_000_000; // 4 Mbps
export const PROXY_RESOLUTION_HEIGHT = 720;
export const THUMBNAIL_TIMESTAMP_MS = 1000; // 1 second into clip
export const METERING_CRON_SCHEDULE = '0 2 * * *'; // 02:00 UTC daily
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
