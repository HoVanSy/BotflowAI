import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ─────────────────────────────────────────────
// Enums
// ─────────────────────────────────────────────

export const planEnum = pgEnum('plan', [
  'free',
  'pro',
  'enterprise',
  'basic',
  'standard',
  'edition',
  'premium',
]);

export const workspaceMemberRoleEnum = pgEnum('workspace_member_role', [
  'owner',
  'admin',
  'editor',
  'member',
]);

export const chatbotStatusEnum = pgEnum('chatbot_status', [
  'active',
  'inactive',
  'training',
]);

export const knowledgeBaseStatusEnum = pgEnum('knowledge_base_status', [
  'pending',
  'processing',
  'ready',
  'error',
]);

export const documentStatusEnum = pgEnum('document_status', [
  'pending',
  'processing',
  'ready',
  'error',
]);

export const messageRoleEnum = pgEnum('message_role', [
  'user',
  'assistant',
  'human',
  'system',
]);

export const conversationStatusEnum = pgEnum('conversation_status', [
  'bot',
  'waiting_human',
  'human',
  'closed',
]);

export const aiModels = pgTable('ai_models', {
  id: varchar('id', { length: 100 }).primaryKey(),
  displayName: varchar('display_name', { length: 120 }).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
});

// ─────────────────────────────────────────────
// 1. users
// ─────────────────────────────────────────────

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  fullName: varchar('full_name', { length: 255 }).notNull(),
  avatarUrl: varchar('avatar_url', { length: 500 }),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// 2. workspaces
// ─────────────────────────────────────────────

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  plan: planEnum('plan').default('free').notNull(),
  monthlyTokenLimit: integer('monthly_token_limit').default(100000).notNull(),
  settings: jsonb('settings'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ─────────────────────────────────────────────
// 3. workspace_members
// ─────────────────────────────────────────────

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceMemberRoleEnum('role').default('member').notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: uniqueIndex('workspace_members_pk').on(table.workspaceId, table.userId),
    workspaceIdx: index('idx_workspace_members_workspace').on(table.workspaceId),
    userIdx: index('idx_workspace_members_user').on(table.userId),
  })
);

// ─────────────────────────────────────────────
// 4. chatbots
// ─────────────────────────────────────────────

export const chatbots = pgTable(
  'chatbots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    systemPrompt: text('system_prompt').notNull().default('You are a helpful assistant.'),
    modelName: varchar('model_name', { length: 100 }).notNull().default('gpt-4o-mini'),
    temperature: real('temperature').notNull().default(0.3), // stored as 0–100 → divide by 100
    maxTokens: integer('max_tokens').notNull().default(1024),
    status: chatbotStatusEnum('status').default('active').notNull(),
    widgetConfig: jsonb('widget_config'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    workspaceIdx: index('idx_chatbots_workspace').on(table.workspaceId),
  })
);

// ─────────────────────────────────────────────
// 5. chatbot_domains
// ─────────────────────────────────────────────

export const chatbotDomains = pgTable(
  'chatbot_domains',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chatbotId: uuid('chatbot_id')
      .notNull()
      .references(() => chatbots.id, { onDelete: 'cascade' }),
    domain: varchar('domain', { length: 253 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    chatbotIdx: index('idx_chatbot_domains_chatbot').on(table.chatbotId),
    uniqueDomain: uniqueIndex('idx_chatbot_domains_unique').on(table.chatbotId, table.domain),
  })
);

export const chatbotApiKeys = pgTable(
  'chatbot_api_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    chatbotId: uuid('chatbot_id')
      .notNull()
      .references(() => chatbots.id, { onDelete: 'cascade' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    name: varchar('name', { length: 100 }).notNull(),
    keyPrefix: varchar('key_prefix', { length: 32 }).notNull(),
    keyHash: varchar('key_hash', { length: 64 }).notNull().unique(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    workspaceIdx: index('idx_chatbot_api_keys_workspace').on(table.workspaceId),
    chatbotIdx: index('idx_chatbot_api_keys_chatbot').on(table.chatbotId),
  })
);

// ─────────────────────────────────────────────
// 6. knowledge_bases
// ─────────────────────────────────────────────

export const knowledgeBases = pgTable(
  'knowledge_bases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chatbotId: uuid('chatbot_id')
      .notNull()
      .references(() => chatbots.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    status: knowledgeBaseStatusEnum('status').default('pending').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    chatbotIdx: index('idx_knowledge_bases_chatbot').on(table.chatbotId),
  })
);

// ─────────────────────────────────────────────
// 7. documents
// ─────────────────────────────────────────────

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    knowledgeBaseId: uuid('knowledge_base_id')
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 100 }),
    sizeBytes: integer('size_bytes'),
    sourceUrl: varchar('source_url', { length: 2048 }),
    errorMessage: text('error_message'),
    status: documentStatusEnum('status').default('pending').notNull(),
    rawText: text('raw_text'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    kbIdx: index('idx_documents_kb').on(table.knowledgeBaseId),
  })
);

// ─────────────────────────────────────────────
// 8. document_chunks  (pgvector)
// ─────────────────────────────────────────────

export const documentChunks = pgTable(
  'document_chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    chatbotId: uuid('chatbot_id')
      .notNull()
      .references(() => chatbots.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    // embedding is managed as raw SQL — Drizzle does not yet have a first-class
    // vector() column type; we add the column via db:push using customType or raw SQL.
    // The column is declared here as text so Drizzle tracks it; actual type is overridden
    // in migration SQL: ALTER TABLE document_chunks ALTER COLUMN embedding TYPE vector(768).
    embedding: text('embedding'), // placeholder; real type = vector(768) via pgvector
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    documentIdx: index('idx_document_chunks_document').on(table.documentId),
    chatbotIdx: index('idx_document_chunks_chatbot').on(table.chatbotId),
  })
);

// ─────────────────────────────────────────────
// 9. conversations
// ─────────────────────────────────────────────

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chatbotId: uuid('chatbot_id')
      .notNull()
      .references(() => chatbots.id, { onDelete: 'cascade' }),
    visitorId: varchar('visitor_id', { length: 255 }).notNull(),
    metadata: jsonb('metadata'),
    status: conversationStatusEnum('status').default('bot').notNull(),
    assignedTo: uuid('assigned_to').references(() => users.id, {
      onDelete: 'set null',
    }),
    handoffRequestedAt: timestamp('handoff_requested_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (table) => ({
    chatbotIdx: index('idx_conversations_chatbot').on(table.chatbotId),
    visitorIdx: index('idx_conversations_visitor').on(table.visitorId),
  })
);

// ─────────────────────────────────────────────
// 10. messages
// ─────────────────────────────────────────────

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: messageRoleEnum('role').notNull(),
    senderId: uuid('sender_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    content: text('content').notNull(),
    tokensUsed: integer('tokens_used').default(0).notNull(),
    readByStaff: boolean('read_by_staff').default(false).notNull(),
    readByVisitor: boolean('read_by_visitor').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    conversationIdx: index('idx_messages_conversation').on(table.conversationId, table.createdAt),
  })
);

// ─────────────────────────────────────────────
// 11. usage_logs
// ─────────────────────────────────────────────

export const usageLogs = pgTable(
  'usage_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    chatbotId: uuid('chatbot_id').references(() => chatbots.id, { onDelete: 'set null' }),
    conversationId: uuid('conversation_id'),
    tokensUsed: integer('tokens_used').notNull(),
    model: varchar('model', { length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    workspaceIdx: index('idx_usage_logs_workspace').on(table.workspaceId, table.createdAt),
  })
);

// ─────────────────────────────────────────────
// Type helpers (Drizzle $inferSelect / $inferInsert)
// ─────────────────────────────────────────────

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;

export type WorkspaceMember = typeof workspaceMembers.$inferSelect;

export type Chatbot = typeof chatbots.$inferSelect;
export type NewChatbot = typeof chatbots.$inferInsert;

export type AiModel = typeof aiModels.$inferSelect;
export type NewAiModel = typeof aiModels.$inferInsert;

export type ChatbotDomain = typeof chatbotDomains.$inferSelect;

export type ChatbotApiKey = typeof chatbotApiKeys.$inferSelect;

export type KnowledgeBase = typeof knowledgeBases.$inferSelect;

export type Document = typeof documents.$inferSelect;

export type DocumentChunk = typeof documentChunks.$inferSelect;

export type Conversation = typeof conversations.$inferSelect;

export type Message = typeof messages.$inferSelect;

export type UsageLog = typeof usageLogs.$inferSelect;
