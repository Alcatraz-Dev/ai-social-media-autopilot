import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ *
 * Identity
 *
 * Credentials and sessions live in CloudHike Auth. This row is the app's
 * profile anchor: workspaces, posts and notifications reference it, so the
 * CloudHike user id is mapped onto it by `authUserId` (or adopted by email
 * when an account created before the provider switch signs in).
 * ------------------------------------------------------------------ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  /** The Better Auth user id. Null until that person signs in here. */
  authUserId: text("auth_user_id").unique(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  plan: text("plan").default("free").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/* ------------------------------------------------------------------ *
 * Identity
 *
 * Users, sessions and credentials live in Neon Auth's `neon_auth` schema on
 * this same branch (Managed Better Auth). The app's `user` row stays the owner
 * of workspaces, posts and connections; `lib/session.ts` maps a Neon Auth
 * identity onto it by authUserId, or adopts an existing profile by email.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Tenancy
 * ------------------------------------------------------------------ */

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    plan: text("plan").default("free").notNull(),
    automationsPaused: boolean("automations_paused").default(false).notNull(),
    notifyOnPublish: boolean("notify_on_publish").default(true).notNull(),
    notifyOnFailure: boolean("notify_on_failure").default(true).notNull(),
    notifyOnAutomation: boolean("notify_on_automation").default(true).notNull(),
    timezone: text("timezone").default("UTC").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("workspace_owner_idx").on(t.ownerId)],
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").default("owner").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("workspace_member_idx").on(t.workspaceId, t.userId)],
);

/* ------------------------------------------------------------------ *
 * Brand + AI configuration (one per workspace)
 * ------------------------------------------------------------------ */

export const brandProfiles = pgTable(
  "brand_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    businessName: text("business_name").default("").notNull(),
    description: text("description").default("").notNull(),
    audience: text("audience").default("").notNull(),
    voice: text("voice").default("").notNull(),
    languages: jsonb("languages").$type<string[]>().default([]).notNull(),
    preferences: text("preferences").default("").notNull(),
    /** Business facts the AI may use in replies. Prices/shipping must be filled by the user. */
    knowledge: text("knowledge").default("").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("brand_workspace_idx").on(t.workspaceId)],
);

export const aiSettings = pgTable(
  "ai_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    model: text("model").default("").notNull(),
    temperature: integer("temperature").default(70).notNull(), // 0-100, divided by 100 for the API
    maxTokens: integer("max_tokens").default(700).notNull(),
    monthlyTokenBudget: integer("monthly_token_budget").default(200_000).notNull(),
    defaultLanguage: text("default_language").default("English").notNull(),
    defaultTone: text("default_tone").default("Confident").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("ai_workspace_idx").on(t.workspaceId)],
);

/* ------------------------------------------------------------------ *
 * Social connections
 * ------------------------------------------------------------------ */

export const socialConnections = pgTable(
  "social_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    composioAccountId: text("composio_account_id"),
    /** Composio entity id used when this account was linked (the workspace owner). */
    composioUserId: text("composio_user_id"),
    handle: text("handle").default("").notNull(),
    displayName: text("display_name").default("").notNull(),
    avatarUrl: text("avatar_url"),
    status: text("status").default("pending").notNull(), // pending | active | expired | error | disconnected
    /**
     * Sealed provider token for networks this app authenticates itself (Threads).
     * Null for Composio-held grants, which never reach this process. Read it only
     * through `lib/token-vault`. API responses must not expose this column.
     */
    accessTokenCipher: text("access_token_cipher"),
    /** Some providers (TikTok) rotate access through a refresh token. Sealed too. */
    refreshTokenCipher: text("refresh_token_cipher"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    capabilities: jsonb("capabilities").$type<Record<string, string>>().default({}).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    lastError: text("last_error"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("connection_workspace_idx").on(t.workspaceId),
    uniqueIndex("connection_composio_idx").on(t.composioAccountId),
  ],
);

/* ------------------------------------------------------------------ *
 * Posts and publishing
 * ------------------------------------------------------------------ */

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").default("").notNull(),
    content: text("content").default("").notNull(),
    status: text("status").default("draft").notNull(), // draft | scheduled | publishing | published | partial | failed | cancelled
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    timezone: text("timezone").default("UTC").notNull(),
    source: text("source").default("composer").notNull(), // composer | studio | duplicate
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("post_workspace_idx").on(t.workspaceId, t.status),
    index("post_schedule_idx").on(t.scheduledAt),
  ],
);

export const postPlatforms = pgTable(
  "post_platforms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").references(() => socialConnections.id, {
      onDelete: "set null",
    }),
    platform: text("platform").notNull(),
    caption: text("caption").default("").notNull(),
    status: text("status").default("draft").notNull(), // draft | scheduled | publishing | published | failed | cancelled
    externalPostId: text("external_post_id"),
    permalink: text("permalink"),
    error: text("error"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("post_platform_post_idx").on(t.postId),
    index("post_platform_status_idx").on(t.status),
  ],
);

export const publicationAttempts = pgTable(
  "publication_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postPlatformId: uuid("post_platform_id")
      .notNull()
      .references(() => postPlatforms.id, { onDelete: "cascade" }),
    attempt: integer("attempt").default(1).notNull(),
    status: text("status").notNull(), // success | failed
    providerRef: text("provider_ref"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("attempt_target_idx").on(t.postPlatformId)],
);

/* ------------------------------------------------------------------ *
 * AI requests
 *
 * The composer hands a request to an Inngest function and polls this row for
 * the result, so the model call happens inside a run (where gen_ai.* metadata
 * is attributed) while the UI still gets a synchronous answer.
 * ------------------------------------------------------------------ */

export const aiRequests = pgTable(
  "ai_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    status: text("status").default("pending").notNull(), // pending | done | error
    result: jsonb("result"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ai_request_workspace_idx").on(t.workspaceId, t.createdAt)],
);

/* ------------------------------------------------------------------ *
 * Media
 * ------------------------------------------------------------------ */

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull(),
    storageDriver: text("storage_driver").default("local").notNull(), // imagekit | local
    storageFileId: text("storage_file_id"),
    storageUrl: text("storage_url"),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    kind: text("kind").notNull(), // image | video
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    durationSeconds: integer("duration_seconds"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("media_workspace_idx").on(t.workspaceId),
    uniqueIndex("media_key_idx").on(t.storageKey),
  ],
);

export const postMedia = pgTable(
  "post_media",
  {
    postId: uuid("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "cascade" }),
    position: integer("position").default(0).notNull(),
  },
  (t) => [uniqueIndex("post_media_idx").on(t.postId, t.mediaId)],
);

/* ------------------------------------------------------------------ *
 * Creative studio
 *
 * A project is the editable document behind the video editor, the image
 * editor or the ad creator. The `document` column holds the composition
 * (see lib/studio/types.ts); exports become ordinary media_assets so the
 * existing composer and publishing pipeline can send them out unchanged.
 * ------------------------------------------------------------------ */

export const studioProjects = pgTable(
  "studio_projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // image | video
    name: text("name").default("Untitled").notNull(),
    /** Source of the project: studio | ad-creator | template */
    source: text("source").default("studio").notNull(),
    document: jsonb("document").$type<Record<string, unknown>>().notNull(),
    /** Last successful export, linked as a normal library asset. */
    lastExportId: uuid("last_export_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("studio_workspace_idx").on(t.workspaceId, t.updatedAt)],
);

/* ------------------------------------------------------------------ *
 * Inbox
 * ------------------------------------------------------------------ */

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => socialConnections.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    externalId: text("external_id").notNull(),
    postExternalId: text("post_external_id"),
    postUrl: text("post_url"),
    permalink: text("permalink"),
    postExcerpt: text("post_excerpt"),
    authorName: text("author_name").default("").notNull(),
    authorHandle: text("author_handle").default("").notNull(),
    authorAvatarUrl: text("author_avatar_url"),
    body: text("body").notNull(),
    sentiment: text("sentiment").default("unknown").notNull(), // positive | negative | neutral | question | spam | unknown
    category: text("category").default("unclassified").notNull(),
    classificationEngine: text("classification_engine").default("none").notNull(), // ai | heuristic | none
    confidence: integer("confidence"),
    likeStatus: text("like_status").default("none").notNull(), // none | liked | failed | unsupported
    replyStatus: text("reply_status").default("none").notNull(), // none | suggested | pending_approval | replied | failed
    aiSuggestion: text("ai_suggestion"),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("comment_workspace_idx").on(t.workspaceId, t.receivedAt),
    uniqueIndex("comment_external_idx").on(t.connectionId, t.externalId),
  ],
);

export const commentReplies = pgTable(
  "comment_replies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id")
      .notNull()
      .references(() => comments.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    mode: text("mode").default("manual").notNull(), // manual | ai | auto
    status: text("status").default("draft").notNull(), // draft | pending_approval | sent | failed | rejected
    externalReplyId: text("external_reply_id"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [index("reply_comment_idx").on(t.commentId)],
);

/* ------------------------------------------------------------------ *
 * Automation
 * ------------------------------------------------------------------ */

export const automationRules = pgTable(
  "automation_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").default("").notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    priority: integer("priority").default(100).notNull(),
    matchType: text("match_type").default("keyword").notNull(), // keyword | sentiment | category | any
    keywords: jsonb("keywords").$type<string[]>().default([]).notNull(),
    categories: jsonb("categories").$type<string[]>().default([]).notNull(),
    platforms: jsonb("platforms").$type<string[]>().default([]).notNull(),
    actions: jsonb("actions").$type<{ like?: boolean; reply?: boolean }>().default({}).notNull(),
    replyMode: text("reply_mode").default("suggest").notNull(), // manual | suggest | approve | auto
    replyInstructions: text("reply_instructions").default("").notNull(),
    /** Deterministic reply used by auto mode when AI is unavailable. {{name}} is replaced. */
    replyTemplate: text("reply_template").default("").notNull(),
    requireApproval: boolean("require_approval").default(true).notNull(),
    dailyLimit: integer("daily_limit").default(25).notNull(),
    cooldownMinutes: integer("cooldown_minutes").default(10).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("rule_workspace_idx").on(t.workspaceId, t.enabled)],
);

export const automationExecutions = pgTable(
  "automation_executions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => automationRules.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id")
      .notNull()
      .references(() => comments.id, { onDelete: "cascade" }),
    action: text("action").notNull(), // like | reply | suggest
    status: text("status").notNull(), // success | failed | skipped | pending
    detail: text("detail"),
    engine: text("engine").default("none").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    // Idempotency: one execution per rule/comment/action, ever.
    uniqueIndex("execution_idempotency_idx").on(t.ruleId, t.commentId, t.action),
    index("execution_workspace_idx").on(t.workspaceId, t.createdAt),
  ],
);

/* ------------------------------------------------------------------ *
 * Operational records
 * ------------------------------------------------------------------ */

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    actorId: text("actor_id"),
    type: text("type").notNull(),
    message: text("message").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("activity_workspace_idx").on(t.workspaceId, t.createdAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").default("").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notification_workspace_idx").on(t.workspaceId, t.createdAt)],
);

export const analyticsSnapshots = pgTable(
  "analytics_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").references(() => socialConnections.id, {
      onDelete: "cascade",
    }),
    platform: text("platform").notNull(),
    source: text("source").default("provider").notNull(),
    metrics: jsonb("metrics").$type<Record<string, number>>().default({}).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("analytics_workspace_idx").on(t.workspaceId, t.capturedAt)],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    task: text("task").notNull(),
    model: text("model").notNull(),
    promptTokens: integer("prompt_tokens").default(0).notNull(),
    completionTokens: integer("completion_tokens").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ai_usage_workspace_idx").on(t.workspaceId, t.createdAt)],
);

export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").notNull(),
    providerRunId: text("provider_run_id"),
    status: text("status").default("pending").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().default({}).notNull(),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("job_kind_idx").on(t.kind, t.createdAt)],
);

/**
 * Transactional email outbox. When an email provider is not configured we keep
 * the message here (never silently pretend it was delivered) so a developer can
 * retrieve the reset link locally.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recipient: text("recipient").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    kind: text("kind").notNull(),
    delivered: boolean("delivered").default(false).notNull(),
    providerError: text("provider_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("email_recipient_idx").on(t.recipient, t.createdAt)],
);

export type Workspace = typeof workspaces.$inferSelect;
export type SocialConnection = typeof socialConnections.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostPlatform = typeof postPlatforms.$inferSelect;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type AutomationRule = typeof automationRules.$inferSelect;
export type BrandProfile = typeof brandProfiles.$inferSelect;
export type AiSettings = typeof aiSettings.$inferSelect;
export type StudioProject = typeof studioProjects.$inferSelect;
