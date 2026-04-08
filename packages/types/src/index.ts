// ─── Enums ───────────────────────────────────────────────────────────────────

export enum UserPlan {
  FREE = 'free',
  CREATOR = 'creator',
  PRO = 'pro',
  TEAM = 'team',
}

export enum PlanStatus {
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  TRIALING = 'trialing',
}

export enum ProjectStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum ProjectRole {
  CREATOR = 'creator',
  EDITOR = 'editor',
  REVIEWER = 'reviewer',
}

export enum SessionStatus {
  RECORDING = 'recording',
  PROCESSING = 'processing',
  READY = 'ready',
  FAILED = 'failed',
}

export enum ClipStatus {
  UPLOADING = 'uploading',
  ASSEMBLING = 'assembling',
  READY = 'ready',
  FAILED = 'failed',
}

export enum ChunkStatus {
  PENDING = 'pending',
  UPLOADED = 'uploaded',
  FAILED = 'failed',
}

export enum VersionStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  TRIALING = 'trialing',
  INCOMPLETE = 'incomplete',
}

export enum AuditAction {
  USER_REGISTER = 'user.register',
  USER_LOGIN = 'user.login',
  USER_LOGOUT = 'user.logout',
  PROJECT_CREATE = 'project.create',
  PROJECT_UPDATE = 'project.update',
  PROJECT_ARCHIVE = 'project.archive',
  PROJECT_DELETE = 'project.delete',
  MEMBER_INVITE = 'member.invite',
  MEMBER_JOIN = 'member.join',
  MEMBER_REMOVE = 'member.remove',
  SESSION_CREATE = 'session.create',
  SESSION_COMPLETE = 'session.complete',
  UPLOAD_START = 'upload.start',
  UPLOAD_CHUNK = 'upload.chunk',
  UPLOAD_FINALIZE = 'upload.finalize',
  CLIP_READY = 'clip.ready',
  CLIP_DOWNLOAD = 'clip.download',
  VERSION_UPLOAD = 'version.upload',
  VERSION_APPROVE = 'version.approve',
  VERSION_REJECT = 'version.reject',
  COMMENT_CREATE = 'comment.create',
  COMMENT_DELETE = 'comment.delete',
  BILLING_CHECKOUT = 'billing.checkout',
  BILLING_PLAN_CHANGE = 'billing.plan_change',
  BILLING_PAYMENT_FAILED = 'billing.payment_failed',
  BILLING_SUBSCRIPTION_CANCELLED = 'billing.subscription_cancelled',
  FEATURE_FLAG_CREATE = 'feature_flag.create',
  FEATURE_FLAG_UPDATE = 'feature_flag.update',
  FEATURE_FLAG_DELETE = 'feature_flag.delete',
  ADMIN_ACTION = 'admin.action',
}

export enum ResourceType {
  USER = 'user',
  PROJECT = 'project',
  SESSION = 'session',
  CLIP = 'clip',
  VERSION = 'version',
  COMMENT = 'comment',
  INVITE = 'invite',
  SUBSCRIPTION = 'subscription',
  FEATURE_FLAG = 'feature_flag',
  UPLOAD_SESSION = 'upload_session',
}

export enum DeviceType {
  IOS = 'ios',
  ANDROID = 'android',
  DESKTOP_MAC = 'desktop_mac',
  DESKTOP_WINDOWS = 'desktop_windows',
  DESKTOP_LINUX = 'desktop_linux',
  WEB = 'web',
}

export enum BillingCycle {
  MONTHLY = 'monthly',
  ANNUAL = 'annual',
}

export enum PermissionLevel {
  NONE = 0,
  READ = 1,
  COMMENT = 2,
  WRITE = 3,
  ADMIN = 4,
  OWNER = 5,
}

// ─── Interfaces ──────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  stripe_customer_id: string | null;
  plan: UserPlan;
  plan_status: PlanStatus;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Project {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ProjectMember {
  id: string;
  project_id: string;
  user_id: string;
  role: ProjectRole;
  invited_by: string | null;
  joined_at: string;
  deleted_at: string | null;
}

export interface Session {
  id: string;
  project_id: string;
  creator_id: string;
  title: string;
  recorded_at: string;
  status: SessionStatus;
  total_chunks: number;
  uploaded_chunks: number;
  created_at: string;
  updated_at: string;
}

export interface Clip {
  id: string;
  session_id: string;
  project_id: string;
  filename: string;
  storage_key: string | null;
  size_bytes: number;
  duration_ms: number;
  resolution_width: number;
  resolution_height: number;
  fps: number;
  codec: string;
  status: ClipStatus;
  sha256_hash: string | null;
  proxy_key: string | null;
  thumbnail_key: string | null;
  created_at: string;
}

export interface ChunkManifestEntry {
  index: number;
  key: string;
  hash: string;
  size: number;
  status: ChunkStatus;
}

export interface UploadSession {
  id: string;
  clip_id: string;
  total_chunks: number;
  manifest: ChunkManifestEntry[];
  created_at: string;
  completed_at: string | null;
}

export interface Version {
  id: string;
  project_id: string;
  session_id: string | null;
  uploaded_by: string;
  title: string;
  storage_key: string;
  size_bytes: number;
  duration_ms: number;
  status: VersionStatus;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface Comment {
  id: string;
  project_id: string;
  version_id: string | null;
  clip_id: string | null;
  author_id: string;
  body: string;
  timecode_ms: number | null;
  parent_id: string | null;
  created_at: string;
  deleted_at: string | null;
}

export interface Invite {
  id: string;
  project_id: string;
  email: string;
  role: ProjectRole;
  token: string;
  invited_by: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  stripe_subscription_id: string;
  stripe_price_id: string;
  plan: UserPlan;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  cancel_at: string | null;
  metered_subscription_item_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_role: string;
  action: AuditAction;
  resource_type: ResourceType;
  resource_id: string;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface FeatureFlag {
  id: string;
  key: string;
  description: string;
  enabled_globally: boolean;
  enabled_for_plans: UserPlan[];
  rollout_percentage: number;
  created_at: string;
  updated_at: string;
}

// ─── API Types ───────────────────────────────────────────────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
}

export interface ApiError {
  code: string;
  message: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: User;
}

// ─── Request Types ───────────────────────────────────────────────────────────

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface CreateProjectRequest {
  name: string;
  description?: string;
}

export interface InviteRequest {
  email: string;
  role: ProjectRole;
}

export interface CreateUploadSessionRequest {
  project_id: string;
  session_id: string;
  filename: string;
  total_chunks: number;
  file_size: number;
  codec: string;
  resolution_width: number;
  resolution_height: number;
  fps: number;
}

export interface UploadChunkRequest {
  upload_session_id: string;
  chunk_index: number;
  chunk_hash: string;
}

export interface FinalizeUploadRequest {
  upload_session_id: string;
}

export interface CreateVersionRequest {
  title: string;
  session_id?: string;
}

export interface CreateCommentRequest {
  project_id: string;
  body: string;
  version_id?: string;
  clip_id?: string;
  timecode_ms?: number;
  parent_id?: string;
}

export interface CheckoutRequest {
  plan: Exclude<UserPlan, UserPlan.FREE>;
  billing_cycle: BillingCycle;
}

export interface ApproveVersionRequest {
  version_id: string;
}

export interface RejectVersionRequest {
  reason: string;
}

// ─── Upload Session Response ─────────────────────────────────────────────────

export interface CreateUploadSessionResponse {
  upload_session_id: string;
  session_token: string;
}

export interface UploadChunkResponse {
  acknowledged: boolean;
  chunk_index: number;
}

export interface UploadStatusResponse {
  total_chunks: number;
  uploaded_chunks: number;
  missing_chunks: number[];
}

export interface FinalizeUploadResponse {
  clip_id: string;
  status: 'assembling';
}

// ─── Checkout Response ───────────────────────────────────────────────────────

export interface CheckoutResponse {
  checkout_url: string;
}

export interface PortalResponse {
  portal_url: string;
}

// ─── WebSocket Event Types ───────────────────────────────────────────────────

export enum WsEventType {
  CLIP_READY = 'clip.ready',
  UPLOAD_PROGRESS = 'upload.progress',
  SESSION_STATUS = 'session.status',
  VERSION_UPLOADED = 'version.uploaded',
  COMMENT_ADDED = 'comment.added',
  MEMBER_JOINED = 'member.joined',
  SYNC_REQUEST = 'sync.request',
  PING = 'ping',
  PONG = 'pong',
}

export interface WsMessage<T = unknown> {
  type: WsEventType;
  payload: T;
  timestamp: string;
}

export interface ClipReadyPayload {
  clip_id: string;
  project_id: string;
  session_id: string;
  clip_metadata: {
    filename: string;
    storage_key: string;
    size_bytes: number;
    duration_ms: number;
    resolution_width: number;
    resolution_height: number;
    sha256_hash: string;
  };
}

export interface UploadProgressPayload {
  upload_session_id: string;
  uploaded_chunks: number;
  total_chunks: number;
  percentage: number;
}

// ─── Plan Limits ─────────────────────────────────────────────────────────────

export interface PlanLimitConfig {
  storage_quota_bytes: number;
  max_projects: number;
  editor_seats: number;
  max_resolution: string;
  publish_integrations: string[];
  version_history_days: number;
}

// ─── Manifest Types (Desktop Sync) ──────────────────────────────────────────

export interface ManifestEntry {
  clip_id: string;
  session_id: string;
  session_title: string;
  project_id: string;
  project_name: string;
  filename: string;
  storage_key: string;
  sha256_hash: string;
  size_bytes: number;
  duration_ms: number;
  created_at: string;
}

export interface ProjectManifest {
  project_id: string;
  project_name: string;
  clips: ManifestEntry[];
  generated_at: string;
}

// ─── Admin Dashboard Types ───────────────────────────────────────────────────

export interface DashboardMetrics {
  mrr: number;
  active_subscriptions: number;
  total_storage_bytes: number;
  churn_rate: number;
  dau: number;
  mau: number;
}

export interface StorageBreakdown {
  user_id: string;
  user_email: string;
  user_name: string;
  plan: UserPlan;
  storage_used_bytes: number;
  storage_quota_bytes: number;
  usage_percentage: number;
}

export interface UploadHealthMetrics {
  success_rate_24h: number;
  avg_chunk_ack_time_ms: number;
  assembly_failure_rate: number;
  active_recording_sessions: number;
}

// ─── JWT Token Claims ────────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  plan: UserPlan;
  role?: string;
  iat: number;
  exp: number;
  jti: string;
}

// ─── Kafka Event Types ───────────────────────────────────────────────────────

export interface KafkaClipReadyEvent {
  clip_id: string;
  project_id: string;
  session_id: string;
  clip_metadata: {
    filename: string;
    storage_key: string;
    size_bytes: number;
    duration_ms: number;
    resolution_width: number;
    resolution_height: number;
    sha256_hash: string;
  };
}

// ─── Notification Types ──────────────────────────────────────────────────────

export interface EmailNotification {
  to: string;
  subject: string;
  template: string;
  data: Record<string, unknown>;
}

export enum EmailTemplate {
  WELCOME = 'welcome',
  INVITE = 'invite',
  VERSION_READY = 'version_ready',
  PAYMENT_FAILED = 'payment_failed',
  STORAGE_WARNING = 'storage_warning',
  DELETION_WARNING = 'deletion_warning',
}
