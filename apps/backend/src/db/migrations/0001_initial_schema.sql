-- Migration: 0001_initial_schema
-- Created at: 2024-01-01T00:00:00.000Z

-- Enums
CREATE TYPE "user_plan" AS ENUM ('free', 'creator', 'pro', 'team');
CREATE TYPE "plan_status" AS ENUM ('active', 'past_due', 'cancelled', 'trialing');
CREATE TYPE "project_status" AS ENUM ('active', 'archived');
CREATE TYPE "project_role" AS ENUM ('creator', 'editor', 'reviewer');
CREATE TYPE "session_status" AS ENUM ('recording', 'processing', 'ready', 'failed');
CREATE TYPE "clip_status" AS ENUM ('uploading', 'assembling', 'ready', 'failed');
CREATE TYPE "version_status" AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE "subscription_status" AS ENUM ('active', 'past_due', 'cancelled', 'trialing', 'incomplete');

-- Users
CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" varchar(320) NOT NULL,
  "password_hash" varchar(255) NOT NULL,
  "name" varchar(255) NOT NULL,
  "avatar_url" text,
  "stripe_customer_id" varchar(255),
  "plan" "user_plan" NOT NULL DEFAULT 'free',
  "plan_status" "plan_status" NOT NULL DEFAULT 'active',
  "storage_quota_bytes" bigint NOT NULL DEFAULT 53687091200,
  "storage_used_bytes" bigint NOT NULL DEFAULT 0,
  "role" varchar(50) NOT NULL DEFAULT 'user',
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX "users_email_unique_idx" ON "users" ("email");
CREATE INDEX "users_stripe_customer_idx" ON "users" ("stripe_customer_id");
CREATE INDEX "users_plan_idx" ON "users" ("plan");

-- Projects
CREATE TABLE IF NOT EXISTS "projects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "owner_id" uuid NOT NULL REFERENCES "users"("id"),
  "name" varchar(255) NOT NULL,
  "description" text,
  "status" "project_status" NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "deleted_at" timestamp with time zone
);

CREATE INDEX "projects_owner_idx" ON "projects" ("owner_id");
CREATE INDEX "projects_status_idx" ON "projects" ("status");

-- Project Members
CREATE TABLE IF NOT EXISTS "project_members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "role" "project_role" NOT NULL,
  "invited_by" uuid REFERENCES "users"("id"),
  "joined_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX "project_members_project_user_idx" ON "project_members" ("project_id", "user_id");
CREATE INDEX "project_members_project_idx" ON "project_members" ("project_id");
CREATE INDEX "project_members_user_idx" ON "project_members" ("user_id");

-- Sessions
CREATE TABLE IF NOT EXISTS "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "creator_id" uuid NOT NULL REFERENCES "users"("id"),
  "title" varchar(255) NOT NULL,
  "recorded_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "status" "session_status" NOT NULL DEFAULT 'recording',
  "total_chunks" integer NOT NULL DEFAULT 0,
  "uploaded_chunks" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX "sessions_project_idx" ON "sessions" ("project_id");
CREATE INDEX "sessions_creator_idx" ON "sessions" ("creator_id");
CREATE INDEX "sessions_status_idx" ON "sessions" ("status");

-- Clips
CREATE TABLE IF NOT EXISTS "clips" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id" uuid NOT NULL REFERENCES "sessions"("id"),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "filename" varchar(255) NOT NULL,
  "storage_key" text,
  "size_bytes" bigint NOT NULL DEFAULT 0,
  "duration_ms" integer NOT NULL DEFAULT 0,
  "resolution_width" integer NOT NULL,
  "resolution_height" integer NOT NULL,
  "fps" integer NOT NULL,
  "codec" varchar(50) NOT NULL,
  "status" "clip_status" NOT NULL DEFAULT 'uploading',
  "sha256_hash" varchar(64),
  "proxy_key" text,
  "thumbnail_key" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX "clips_session_idx" ON "clips" ("session_id");
CREATE INDEX "clips_project_idx" ON "clips" ("project_id");
CREATE INDEX "clips_status_idx" ON "clips" ("status");

-- Upload Sessions
CREATE TABLE IF NOT EXISTS "upload_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "clip_id" uuid NOT NULL REFERENCES "clips"("id"),
  "total_chunks" integer NOT NULL,
  "manifest" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "completed_at" timestamp with time zone
);

CREATE INDEX "upload_sessions_clip_idx" ON "upload_sessions" ("clip_id");

-- Versions
CREATE TABLE IF NOT EXISTS "versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "session_id" uuid REFERENCES "sessions"("id"),
  "uploaded_by" uuid NOT NULL REFERENCES "users"("id"),
  "title" varchar(255) NOT NULL,
  "storage_key" text NOT NULL,
  "size_bytes" bigint NOT NULL DEFAULT 0,
  "duration_ms" integer NOT NULL DEFAULT 0,
  "status" "version_status" NOT NULL DEFAULT 'pending',
  "approved_by" uuid REFERENCES "users"("id"),
  "approved_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX "versions_project_idx" ON "versions" ("project_id");
CREATE INDEX "versions_uploaded_by_idx" ON "versions" ("uploaded_by");
CREATE INDEX "versions_status_idx" ON "versions" ("status");

-- Comments
CREATE TABLE IF NOT EXISTS "comments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "version_id" uuid REFERENCES "versions"("id"),
  "clip_id" uuid REFERENCES "clips"("id"),
  "author_id" uuid NOT NULL REFERENCES "users"("id"),
  "body" text NOT NULL,
  "timecode_ms" integer,
  "parent_id" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "deleted_at" timestamp with time zone
);

CREATE INDEX "comments_project_idx" ON "comments" ("project_id");
CREATE INDEX "comments_version_idx" ON "comments" ("version_id");
CREATE INDEX "comments_clip_idx" ON "comments" ("clip_id");
CREATE INDEX "comments_author_idx" ON "comments" ("author_id");
CREATE INDEX "comments_parent_idx" ON "comments" ("parent_id");

-- Invites
CREATE TABLE IF NOT EXISTS "invites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" uuid NOT NULL REFERENCES "projects"("id"),
  "email" varchar(320) NOT NULL,
  "role" "project_role" NOT NULL,
  "token" varchar(255) NOT NULL,
  "invited_by" uuid NOT NULL REFERENCES "users"("id"),
  "expires_at" timestamp with time zone NOT NULL,
  "accepted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX "invites_token_unique_idx" ON "invites" ("token");
CREATE INDEX "invites_project_idx" ON "invites" ("project_id");
CREATE INDEX "invites_email_idx" ON "invites" ("email");

-- Subscriptions
CREATE TABLE IF NOT EXISTS "subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "stripe_subscription_id" varchar(255) NOT NULL,
  "stripe_price_id" varchar(255) NOT NULL,
  "plan" "user_plan" NOT NULL,
  "status" "subscription_status" NOT NULL,
  "current_period_start" timestamp with time zone NOT NULL,
  "current_period_end" timestamp with time zone NOT NULL,
  "cancel_at" timestamp with time zone,
  "metered_subscription_item_id" varchar(255),
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX "subscriptions_user_idx" ON "subscriptions" ("user_id");
CREATE UNIQUE INDEX "subscriptions_stripe_sub_idx" ON "subscriptions" ("stripe_subscription_id");
CREATE INDEX "subscriptions_plan_idx" ON "subscriptions" ("plan");
CREATE INDEX "subscriptions_status_idx" ON "subscriptions" ("status");

-- Audit Logs (APPEND-ONLY: application layer must never UPDATE or DELETE rows)
CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_id" uuid NOT NULL,
  "actor_role" varchar(50) NOT NULL,
  "action" varchar(100) NOT NULL,
  "resource_type" varchar(50) NOT NULL,
  "resource_id" varchar(255) NOT NULL,
  "ip_address" varchar(45),
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" ("actor_id");
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" ("action");
CREATE INDEX "audit_logs_resource_type_idx" ON "audit_logs" ("resource_type");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" ("created_at");

-- Feature Flags
CREATE TABLE IF NOT EXISTS "feature_flags" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "key" varchar(100) NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "enabled_globally" boolean NOT NULL DEFAULT false,
  "enabled_for_plans" jsonb NOT NULL DEFAULT '[]',
  "rollout_percentage" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT NOW(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX "feature_flags_key_unique_idx" ON "feature_flags" ("key");

-- Prevent DELETE on audit_logs via a trigger
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs table is append-only. UPDATE and DELETE operations are not allowed.';
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update
  BEFORE UPDATE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_modification();

CREATE TRIGGER audit_logs_no_delete
  BEFORE DELETE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_modification();

-- Auto-update updated_at timestamp function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at BEFORE UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER projects_updated_at BEFORE UPDATE ON "projects"
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER sessions_updated_at BEFORE UPDATE ON "sessions"
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER subscriptions_updated_at BEFORE UPDATE ON "subscriptions"
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER feature_flags_updated_at BEFORE UPDATE ON "feature_flags"
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
