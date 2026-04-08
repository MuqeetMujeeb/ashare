import { relations } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  bigint,
  boolean,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ─── Enums ───────────────────────────────────────────────────────────────────

export const userPlanEnum = pgEnum('user_plan', ['free', 'creator', 'pro', 'team']);
export const planStatusEnum = pgEnum('plan_status', ['active', 'past_due', 'cancelled', 'trialing']);
export const projectStatusEnum = pgEnum('project_status', ['active', 'archived']);
export const projectRoleEnum = pgEnum('project_role', ['creator', 'editor', 'reviewer']);
export const sessionStatusEnum = pgEnum('session_status', ['recording', 'processing', 'ready', 'failed']);
export const clipStatusEnum = pgEnum('clip_status', ['uploading', 'assembling', 'ready', 'failed']);
export const versionStatusEnum = pgEnum('version_status', ['pending', 'approved', 'rejected']);
export const subscriptionStatusEnum = pgEnum('subscription_status', ['active', 'past_due', 'cancelled', 'trialing', 'incomplete']);

// ─── Users ───────────────────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 320 }).notNull(),
    password_hash: varchar('password_hash', { length: 255 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    avatar_url: text('avatar_url'),
    stripe_customer_id: varchar('stripe_customer_id', { length: 255 }),
    plan: userPlanEnum('plan').notNull().default('free'),
    plan_status: planStatusEnum('plan_status').notNull().default('active'),
    storage_quota_bytes: bigint('storage_quota_bytes', { mode: 'number' }).notNull().default(53687091200), // 50 GB
    storage_used_bytes: bigint('storage_used_bytes', { mode: 'number' }).notNull().default(0),
    role: varchar('role', { length: 50 }).notNull().default('user'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deleted_at: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    emailUniqueIdx: uniqueIndex('users_email_unique_idx').on(table.email),
    stripeCustomerIdx: index('users_stripe_customer_idx').on(table.stripe_customer_id),
    planIdx: index('users_plan_idx').on(table.plan),
  }),
);

// ─── Projects ────────────────────────────────────────────────────────────────

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    owner_id: uuid('owner_id').notNull().references(() => users.id),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    status: projectStatusEnum('status').notNull().default('active'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deleted_at: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    ownerIdx: index('projects_owner_idx').on(table.owner_id),
    statusIdx: index('projects_status_idx').on(table.status),
  }),
);

// ─── Project Members ─────────────────────────────────────────────────────────

export const projectMembers = pgTable(
  'project_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    project_id: uuid('project_id').notNull().references(() => projects.id),
    user_id: uuid('user_id').notNull().references(() => users.id),
    role: projectRoleEnum('role').notNull(),
    invited_by: uuid('invited_by').references(() => users.id),
    joined_at: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    deleted_at: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    projectUserIdx: uniqueIndex('project_members_project_user_idx').on(
      table.project_id,
      table.user_id,
    ),
    projectIdx: index('project_members_project_idx').on(table.project_id),
    userIdx: index('project_members_user_idx').on(table.user_id),
  }),
);

// ─── Sessions ────────────────────────────────────────────────────────────────

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    project_id: uuid('project_id').notNull().references(() => projects.id),
    creator_id: uuid('creator_id').notNull().references(() => users.id),
    title: varchar('title', { length: 255 }).notNull(),
    recorded_at: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    status: sessionStatusEnum('status').notNull().default('recording'),
    total_chunks: integer('total_chunks').notNull().default(0),
    uploaded_chunks: integer('uploaded_chunks').notNull().default(0),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    projectIdx: index('sessions_project_idx').on(table.project_id),
    creatorIdx: index('sessions_creator_idx').on(table.creator_id),
    statusIdx: index('sessions_status_idx').on(table.status),
  }),
);

// ─── Clips ───────────────────────────────────────────────────────────────────

export const clips = pgTable(
  'clips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    session_id: uuid('session_id').notNull().references(() => sessions.id),
    project_id: uuid('project_id').notNull().references(() => projects.id),
    filename: varchar('filename', { length: 255 }).notNull(),
    storage_key: text('storage_key'),
    size_bytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    duration_ms: integer('duration_ms').notNull().default(0),
    resolution_width: integer('resolution_width').notNull(),
    resolution_height: integer('resolution_height').notNull(),
    fps: integer('fps').notNull(),
    codec: varchar('codec', { length: 50 }).notNull(),
    status: clipStatusEnum('status').notNull().default('uploading'),
    sha256_hash: varchar('sha256_hash', { length: 64 }),
    proxy_key: text('proxy_key'),
    thumbnail_key: text('thumbnail_key'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionIdx: index('clips_session_idx').on(table.session_id),
    projectIdx: index('clips_project_idx').on(table.project_id),
    statusIdx: index('clips_status_idx').on(table.status),
  }),
);

// ─── Upload Sessions ─────────────────────────────────────────────────────────

export const uploadSessions = pgTable(
  'upload_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clip_id: uuid('clip_id').notNull().references(() => clips.id),
    total_chunks: integer('total_chunks').notNull(),
    manifest: jsonb('manifest').notNull().$type<Array<{
      index: number;
      key: string;
      hash: string;
      size: number;
      status: string;
    }>>(),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    completed_at: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => ({
    clipIdx: index('upload_sessions_clip_idx').on(table.clip_id),
  }),
);

// ─── Versions ────────────────────────────────────────────────────────────────

export const versions = pgTable(
  'versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    project_id: uuid('project_id').notNull().references(() => projects.id),
    session_id: uuid('session_id').references(() => sessions.id),
    uploaded_by: uuid('uploaded_by').notNull().references(() => users.id),
    title: varchar('title', { length: 255 }).notNull(),
    storage_key: text('storage_key').notNull(),
    size_bytes: bigint('size_bytes', { mode: 'number' }).notNull().default(0),
    duration_ms: integer('duration_ms').notNull().default(0),
    status: versionStatusEnum('status').notNull().default('pending'),
    approved_by: uuid('approved_by').references(() => users.id),
    approved_at: timestamp('approved_at', { withTimezone: true }),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    projectIdx: index('versions_project_idx').on(table.project_id),
    uploadedByIdx: index('versions_uploaded_by_idx').on(table.uploaded_by),
    statusIdx: index('versions_status_idx').on(table.status),
  }),
);

// ─── Comments ────────────────────────────────────────────────────────────────

export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    project_id: uuid('project_id').notNull().references(() => projects.id),
    version_id: uuid('version_id').references(() => versions.id),
    clip_id: uuid('clip_id').references(() => clips.id),
    author_id: uuid('author_id').notNull().references(() => users.id),
    body: text('body').notNull(),
    timecode_ms: integer('timecode_ms'),
    parent_id: uuid('parent_id'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deleted_at: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => ({
    projectIdx: index('comments_project_idx').on(table.project_id),
    versionIdx: index('comments_version_idx').on(table.version_id),
    clipIdx: index('comments_clip_idx').on(table.clip_id),
    authorIdx: index('comments_author_idx').on(table.author_id),
    parentIdx: index('comments_parent_idx').on(table.parent_id),
  }),
);

// ─── Invites ─────────────────────────────────────────────────────────────────

export const invites = pgTable(
  'invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    project_id: uuid('project_id').notNull().references(() => projects.id),
    email: varchar('email', { length: 320 }).notNull(),
    role: projectRoleEnum('role').notNull(),
    token: varchar('token', { length: 255 }).notNull(),
    invited_by: uuid('invited_by').notNull().references(() => users.id),
    expires_at: timestamp('expires_at', { withTimezone: true }).notNull(),
    accepted_at: timestamp('accepted_at', { withTimezone: true }),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    tokenUniqueIdx: uniqueIndex('invites_token_unique_idx').on(table.token),
    projectIdx: index('invites_project_idx').on(table.project_id),
    emailIdx: index('invites_email_idx').on(table.email),
  }),
);

// ─── Subscriptions ───────────────────────────────────────────────────────────

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    user_id: uuid('user_id').notNull().references(() => users.id),
    stripe_subscription_id: varchar('stripe_subscription_id', { length: 255 }).notNull(),
    stripe_price_id: varchar('stripe_price_id', { length: 255 }).notNull(),
    plan: userPlanEnum('plan').notNull(),
    status: subscriptionStatusEnum('status').notNull(),
    current_period_start: timestamp('current_period_start', { withTimezone: true }).notNull(),
    current_period_end: timestamp('current_period_end', { withTimezone: true }).notNull(),
    cancel_at: timestamp('cancel_at', { withTimezone: true }),
    metered_subscription_item_id: varchar('metered_subscription_item_id', { length: 255 }),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    userIdx: index('subscriptions_user_idx').on(table.user_id),
    stripeSubIdx: uniqueIndex('subscriptions_stripe_sub_idx').on(table.stripe_subscription_id),
    planIdx: index('subscriptions_plan_idx').on(table.plan),
    statusIdx: index('subscriptions_status_idx').on(table.status),
  }),
);

// ─── Audit Logs (APPEND-ONLY) ────────────────────────────────────────────────

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actor_id: uuid('actor_id').notNull(),
    actor_role: varchar('actor_role', { length: 50 }).notNull(),
    action: varchar('action', { length: 100 }).notNull(),
    resource_type: varchar('resource_type', { length: 50 }).notNull(),
    resource_id: varchar('resource_id', { length: 255 }).notNull(),
    ip_address: varchar('ip_address', { length: 45 }),
    metadata: jsonb('metadata').notNull().default({}),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    actorIdx: index('audit_logs_actor_idx').on(table.actor_id),
    actionIdx: index('audit_logs_action_idx').on(table.action),
    resourceTypeIdx: index('audit_logs_resource_type_idx').on(table.resource_type),
    createdAtIdx: index('audit_logs_created_at_idx').on(table.created_at),
  }),
);

// ─── Feature Flags ───────────────────────────────────────────────────────────

export const featureFlags = pgTable(
  'feature_flags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    key: varchar('key', { length: 100 }).notNull(),
    description: text('description').notNull().default(''),
    enabled_globally: boolean('enabled_globally').notNull().default(false),
    enabled_for_plans: jsonb('enabled_for_plans').notNull().default([]).$type<string[]>(),
    rollout_percentage: integer('rollout_percentage').notNull().default(0),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    keyUniqueIdx: uniqueIndex('feature_flags_key_unique_idx').on(table.key),
  }),
);

// ─── Relations ───────────────────────────────────────────────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  ownedProjects: many(projects),
  memberships: many(projectMembers),
  sessions: many(sessions),
  versions: many(versions),
  comments: many(comments),
  subscriptions: many(subscriptions),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, { fields: [projects.owner_id], references: [users.id] }),
  members: many(projectMembers),
  sessions: many(sessions),
  clips: many(clips),
  versions: many(versions),
  comments: many(comments),
  invites: many(invites),
}));

export const projectMembersRelations = relations(projectMembers, ({ one }) => ({
  project: one(projects, { fields: [projectMembers.project_id], references: [projects.id] }),
  user: one(users, { fields: [projectMembers.user_id], references: [users.id] }),
}));

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  project: one(projects, { fields: [sessions.project_id], references: [projects.id] }),
  creator: one(users, { fields: [sessions.creator_id], references: [users.id] }),
  clips: many(clips),
}));

export const clipsRelations = relations(clips, ({ one, many }) => ({
  session: one(sessions, { fields: [clips.session_id], references: [sessions.id] }),
  project: one(projects, { fields: [clips.project_id], references: [projects.id] }),
  uploadSessions: many(uploadSessions),
  comments: many(comments),
}));

export const uploadSessionsRelations = relations(uploadSessions, ({ one }) => ({
  clip: one(clips, { fields: [uploadSessions.clip_id], references: [clips.id] }),
}));

export const versionsRelations = relations(versions, ({ one, many }) => ({
  project: one(projects, { fields: [versions.project_id], references: [projects.id] }),
  session: one(sessions, { fields: [versions.session_id], references: [sessions.id] }),
  uploadedByUser: one(users, { fields: [versions.uploaded_by], references: [users.id] }),
  comments: many(comments),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  project: one(projects, { fields: [comments.project_id], references: [projects.id] }),
  version: one(versions, { fields: [comments.version_id], references: [versions.id] }),
  clip: one(clips, { fields: [comments.clip_id], references: [clips.id] }),
  author: one(users, { fields: [comments.author_id], references: [users.id] }),
}));

export const invitesRelations = relations(invites, ({ one }) => ({
  project: one(projects, { fields: [invites.project_id], references: [projects.id] }),
  invitedByUser: one(users, { fields: [invites.invited_by], references: [users.id] }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(users, { fields: [subscriptions.user_id], references: [users.id] }),
}));
