import { relations } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

import {
  INVITATION_MODES,
  REPORTER_ONBOARDING_STATES,
  TICKET_STATUSES,
  TRIAGE_MODES,
  TRIAGE_SESSION_STATUSES,
  TRIAGE_SNAPSHOT_STAGES,
  USER_ROLES,
  type TriageMessageTurn,
} from '../domain/ticket'
import {
  IMPACT_LEVELS,
  PRIORITY_LEVELS,
  TICKET_CATEGORIES,
  URGENCY_LEVELS,
} from '../domain/triage'

// ============================================================================
// PostgreSQL Enums (Single Source of Truth dari src/domain/*)
// ============================================================================

export const userRoleEnum = pgEnum('user_role', USER_ROLES)
export const ticketCategoryEnum = pgEnum('ticket_category', TICKET_CATEGORIES)
export const impactLevelEnum = pgEnum('impact_level', IMPACT_LEVELS)
export const urgencyLevelEnum = pgEnum('urgency_level', URGENCY_LEVELS)
export const priorityLevelEnum = pgEnum('priority_level', PRIORITY_LEVELS)
export const ticketStatusEnum = pgEnum('ticket_status', TICKET_STATUSES)
export const triageModeEnum = pgEnum('triage_mode', TRIAGE_MODES)
export const triageSnapshotStageEnum = pgEnum(
  'triage_snapshot_stage',
  TRIAGE_SNAPSHOT_STAGES,
)
export const invitationModeEnum = pgEnum('invitation_mode', INVITATION_MODES)
export const triageSessionStatusEnum = pgEnum(
  'triage_session_status',
  TRIAGE_SESSION_STATUSES,
)
export const reporterOnboardingStateEnum = pgEnum(
  'reporter_onboarding_state',
  REPORTER_ONBOARDING_STATES,
)

// ============================================================================
// Better Auth Core Tables (user, session, account, verification)
// ============================================================================

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: userRoleEnum('role').notNull().default('it_support'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
)

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', {
      withTimezone: true,
    }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('account_user_id_idx').on(table.userId)],
)

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
)

// ============================================================================
// Domain Tables: Undangan & Pelapor Karyawan Telegram
// ============================================================================

export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 32 }).notNull().unique(),
    mode: invitationModeEnum('mode').notNull().default('single_user'),
    prefilledName: text('prefilled_name'),
    locationUnit: text('location_unit').notNull(),
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdById: text('created_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('invitations_is_active_idx').on(table.isActive),
    index('invitations_created_by_idx').on(table.createdById),
  ],
)

export const telegramReporters = pgTable(
  'telegram_reporters',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    telegramUserId: varchar('telegram_user_id', { length: 32 })
      .notNull()
      .unique(),
    telegramChatId: varchar('telegram_chat_id', { length: 32 }).notNull(),
    telegramUsername: text('telegram_username'),
    fullName: text('full_name').notNull(),
    locationUnit: text('location_unit').notNull(),
    onboardingState: reporterOnboardingStateEnum('onboarding_state')
      .notNull()
      .default('active'),
    invitationId: uuid('invitation_id').references(() => invitations.id, {
      onDelete: 'set null',
    }),
    isActive: boolean('is_active').notNull().default(true),
    activatedAt: timestamp('activated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('telegram_reporters_chat_id_idx').on(table.telegramChatId),
    index('telegram_reporters_location_idx').on(table.locationUnit),
  ],
)

// ============================================================================
// Domain Tables: Sesi Percakapan, Tiket, Snapshot Triase, Audit Koreksi, Log
// ============================================================================

export const triageSessions = pgTable(
  'triage_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => telegramReporters.id, { onDelete: 'cascade' }),
    telegramChatId: varchar('telegram_chat_id', { length: 32 }).notNull(),
    status: triageSessionStatusEnum('status').notNull().default('collecting'),
    clarificationCount: integer('clarification_count').notNull().default(0),
    conversationMessages: jsonb('conversation_messages')
      .$type<TriageMessageTurn[]>()
      .notNull()
      .default([]),
    triageMode: triageModeEnum('triage_mode').notNull().default('llm_auto'),
    draftKategori: ticketCategoryEnum('draft_kategori'),
    draftDampak: impactLevelEnum('draft_dampak'),
    draftUrgensi: urgencyLevelEnum('draft_urgensi'),
    draftPrioritas: priorityLevelEnum('draft_prioritas'),
    draftRingkasan: text('draft_ringkasan'),
    draftAlasan: text('draft_alasan'),
    lastQuestion: text('last_question'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    index('triage_sessions_reporter_status_idx').on(
      table.reporterId,
      table.status,
    ),
    index('triage_sessions_chat_id_idx').on(table.telegramChatId),
  ],
)

export const ticketSequences = pgTable('ticket_sequences', {
  year: integer('year').primaryKey(),
  lastSeq: integer('last_seq').notNull().default(0),
})

export const tickets = pgTable(
  'tickets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketCode: varchar('ticket_code', { length: 24 }).notNull().unique(),
    sessionId: uuid('session_id')
      .unique()
      .references(() => triageSessions.id, { onDelete: 'set null' }),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => telegramReporters.id, { onDelete: 'restrict' }),
    assignedToId: text('assigned_to_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    status: ticketStatusEnum('status').notNull().default('open'),
    triageMode: triageModeEnum('triage_mode').notNull().default('llm_auto'),
    // Nullable hanya ketika triage_mode = 'manual_fallback' sebelum IT Support melengkapi label
    kategori: ticketCategoryEnum('kategori'),
    dampak: impactLevelEnum('dampak'),
    urgensi: urgencyLevelEnum('urgensi'),
    prioritas: priorityLevelEnum('prioritas').notNull(),
    ringkasanMasalah: text('ringkasan_masalah').notNull(),
    alasanTriase: text('alasan_triase'),
    pesanAwal: text('pesan_awal').notNull(),
    transkripLengkap: text('transkrip_lengkap').notNull(),
    jumlahKlarifikasi: integer('jumlah_klarifikasi').notNull().default(0),
    catatanPenyelesaian: text('catatan_penyelesaian'),
    telegramGroupMessageId: varchar('telegram_group_message_id', {
      length: 32,
    }),
    isCorrected: boolean('is_corrected').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    inProgressAt: timestamp('in_progress_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('tickets_status_prioritas_idx').on(table.status, table.prioritas),
    index('tickets_kategori_idx').on(table.kategori),
    index('tickets_reporter_idx').on(table.reporterId),
    index('tickets_created_at_idx').on(table.createdAt),
  ],
)

export const triageSnapshots = pgTable(
  'triage_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => triageSessions.id, { onDelete: 'cascade' }),
    ticketId: uuid('ticket_id').references(() => tickets.id, {
      onDelete: 'set null',
    }),
    stage: triageSnapshotStageEnum('stage').notNull(),
    roundNumber: integer('round_number').notNull().default(0),
    modelName: text('model_name').notNull(),
    kategori: ticketCategoryEnum('kategori').notNull(),
    dampak: impactLevelEnum('dampak').notNull(),
    urgensi: urgencyLevelEnum('urgensi').notNull(),
    prioritas: priorityLevelEnum('prioritas').notNull(),
    butuhKlarifikasi: boolean('butuh_klarifikasi').notNull(),
    pertanyaanKlarifikasi: text('pertanyaan_klarifikasi'),
    ringkasanMasalah: text('ringkasan_masalah').notNull(),
    alasanSingkat: text('alasan_singkat').notNull(),
    rawResponseJson: jsonb('raw_response_json'),
    latencyMs: integer('latency_ms'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('triage_snapshots_session_idx').on(table.sessionId),
    index('triage_snapshots_ticket_stage_idx').on(table.ticketId, table.stage),
  ],
)

export const ticketCorrections = pgTable(
  'ticket_corrections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    correctedById: text('corrected_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    oldKategori: ticketCategoryEnum('old_kategori'),
    newKategori: ticketCategoryEnum('new_kategori'),
    oldDampak: impactLevelEnum('old_dampak'),
    newDampak: impactLevelEnum('new_dampak'),
    oldUrgensi: urgencyLevelEnum('old_urgensi'),
    newUrgensi: urgencyLevelEnum('new_urgensi'),
    oldPrioritas: priorityLevelEnum('old_prioritas').notNull(),
    newPrioritas: priorityLevelEnum('new_prioritas').notNull(),
    catatanKoreksi: text('catatan_koreksi').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('ticket_corrections_ticket_idx').on(table.ticketId),
    index('ticket_corrections_by_idx').on(table.correctedById),
  ],
)

export const systemErrorLogs = pgTable(
  'system_error_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    source: varchar('source', { length: 64 }).notNull(),
    severity: varchar('severity', { length: 16 }).notNull().default('error'),
    errorCode: varchar('error_code', { length: 64 }),
    message: text('message').notNull(),
    contextJson: jsonb('context_json'),
    sessionId: uuid('session_id').references(() => triageSessions.id, {
      onDelete: 'set null',
    }),
    ticketId: uuid('ticket_id').references(() => tickets.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('system_error_logs_source_created_idx').on(
      table.source,
      table.createdAt,
    ),
  ],
)

// ============================================================================
// Drizzle Relations
// ============================================================================

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  createdInvitations: many(invitations),
  assignedTickets: many(tickets),
  corrections: many(ticketCorrections),
}))

export const invitationsRelations = relations(invitations, ({ one, many }) => ({
  createdBy: one(user, {
    fields: [invitations.createdById],
    references: [user.id],
  }),
  reporters: many(telegramReporters),
}))

export const telegramReportersRelations = relations(
  telegramReporters,
  ({ one, many }) => ({
    invitation: one(invitations, {
      fields: [telegramReporters.invitationId],
      references: [invitations.id],
    }),
    sessions: many(triageSessions),
    tickets: many(tickets),
  }),
)

export const triageSessionsRelations = relations(
  triageSessions,
  ({ one, many }) => ({
    reporter: one(telegramReporters, {
      fields: [triageSessions.reporterId],
      references: [telegramReporters.id],
    }),
    snapshots: many(triageSnapshots),
    ticket: one(tickets, {
      fields: [triageSessions.id],
      references: [tickets.sessionId],
    }),
  }),
)

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  session: one(triageSessions, {
    fields: [tickets.sessionId],
    references: [triageSessions.id],
  }),
  reporter: one(telegramReporters, {
    fields: [tickets.reporterId],
    references: [telegramReporters.id],
  }),
  assignedTo: one(user, {
    fields: [tickets.assignedToId],
    references: [user.id],
  }),
  snapshots: many(triageSnapshots),
  corrections: many(ticketCorrections),
}))

export const triageSnapshotsRelations = relations(
  triageSnapshots,
  ({ one }) => ({
    session: one(triageSessions, {
      fields: [triageSnapshots.sessionId],
      references: [triageSessions.id],
    }),
    ticket: one(tickets, {
      fields: [triageSnapshots.ticketId],
      references: [tickets.id],
    }),
  }),
)

export const ticketCorrectionsRelations = relations(
  ticketCorrections,
  ({ one }) => ({
    ticket: one(tickets, {
      fields: [ticketCorrections.ticketId],
      references: [tickets.id],
    }),
    correctedBy: one(user, {
      fields: [ticketCorrections.correctedById],
      references: [user.id],
    }),
  }),
)
