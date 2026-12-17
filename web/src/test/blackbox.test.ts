import crypto from 'node:crypto'
import { config } from 'dotenv'
import { asc, eq, inArray, or } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Muat web/.env sebelum impor dinamis modul DB/Better Auth agar Pool membaca DATABASE_URL lokal
config({ path: ['.env.local', '.env'] })

import type { Database } from '#/db'
import {
  invitations,
  session,
  systemErrorLogs,
  telegramReporters,
  ticketCorrections,
  tickets,
  triageSessions,
  triageSnapshots,
  user,
} from '#/db/schema'
import type { TicketStatus, TriageMode } from '#/domain/ticket'
import {
  MAX_CLARIFICATION_ROUNDS,
  computeItilPriority,
  evaluateServerTriagePolicy,
  llmTriageOutputSchema,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '#/domain/triage'
import { logger } from '#/lib/logger'
import {
  TICKETS_CSV_HEADERS,
  buildTicketsCsv,
  getServiceReport,
  parseReportDateRange,
} from '#/server/reports/report-service'
import {
  notifyReporterStatusChange,
  telegramUpdateSchema,
  type TelegramGateway,
  type TelegramInlineKeyboardMarkup,
  type TelegramSendMessageOptions,
  type TelegramSentMessage,
  type TelegramUpdate,
  type TicketStatusUpdatePayload,
} from '#/server/telegram/telegram-api'
import { parseTriageCallbackData } from '#/server/telegram/telegram-messages'
import {
  createTelegramWebhookHandler,
  verifyWebhookSecret,
} from '#/server/telegram/webhook-handler'
import {
  correctTicketTriage,
  getTicketDetail,
  listTickets,
  updateTicketStatus,
} from '#/server/tickets/ticket-service'
import type {
  GeminiContentCaller,
  GeminiGenerateRequest,
} from '#/server/triage/gemini-client'
import { createTriageRunner } from '#/server/triage/triage-service'
import {
  createWebUser,
  setWebUserActive,
  updateWebUser,
} from '#/server/users/user-admin-service'

type DbModule = typeof import('#/db')
type AuthModule = typeof import('#/lib/auth')
type AuthGuardModule = typeof import('#/server/auth-guard')
type HealthRouteModule = typeof import('#/routes/api/health')
type WebhookRouteModule = typeof import('#/routes/api/telegram/webhook')
type ExportRouteModule = typeof import('#/routes/api/reports/export')

type RouteHttpHandler = (ctx: {
  request: Request
}) => Promise<Response> | Response

interface RouteWithServerHandlers {
  options: {
    server?: {
      handlers?: Partial<Record<'GET' | 'POST', RouteHttpHandler>>
    }
  }
}

interface RecordedSentMessage {
  chatId: string
  text: string
  options?: TelegramSendMessageOptions
  messageId: number
}

interface RecordedCallbackAnswer {
  callbackQueryId: string
  text?: string
}

interface RecordedMarkupEdit {
  chatId: string
  messageId: number
  replyMarkup?: TelegramInlineKeyboardMarkup
}

interface RecordedGroupNotification {
  text: string
  groupId?: string
  messageId: number
}

interface RecordedStatusUpdate {
  chatId: string
  payload: TicketStatusUpdatePayload
}

function getRouteHandler(
  route: unknown,
  method: 'GET' | 'POST',
): RouteHttpHandler {
  const typed = route as RouteWithServerHandlers
  const handler = typed.options.server?.handlers?.[method]
  if (typeof handler !== 'function') {
    throw new Error(`Handler HTTP ${method} tidak ditemukan pada objek rute.`)
  }
  return handler
}

function extractCookieHeader(response: Response): string {
  const rawCookies = response.headers.getSetCookie()
  if (rawCookies.length > 0) {
    return rawCookies.map((item) => item.split(';')[0]).join('; ')
  }
  const singleHeader = response.headers.get('set-cookie')
  if (!singleHeader) {
    return ''
  }
  return singleHeader.split(';')[0] ?? ''
}

function createFakeTelegramGateway() {
  let nextMessageId = 5000
  const sentMessages: RecordedSentMessage[] = []
  const callbackAnswers: RecordedCallbackAnswer[] = []
  const markupEdits: RecordedMarkupEdit[] = []
  const groupNotifications: RecordedGroupNotification[] = []
  const statusUpdates: RecordedStatusUpdate[] = []

  const gateway: TelegramGateway = {
    async sendMessage(chatId, text, options): Promise<TelegramSentMessage> {
      const messageId = ++nextMessageId
      sentMessages.push({ chatId, text, options, messageId })
      return { messageId, chatId }
    },
    async answerCallbackQuery(callbackQueryId, text): Promise<void> {
      callbackAnswers.push({ callbackQueryId, text })
    },
    async editMessageReplyMarkup(
      chatId,
      messageId,
      replyMarkup,
    ): Promise<void> {
      markupEdits.push({ chatId, messageId, replyMarkup })
    },
    async sendItGroupNotification(
      text,
      groupId,
    ): Promise<TelegramSentMessage | null> {
      const messageId = ++nextMessageId
      groupNotifications.push({ text, groupId, messageId })
      return { messageId, chatId: groupId ?? '-100999001' }
    },
    async sendTicketStatusUpdate(
      chatId,
      payload,
    ): Promise<TelegramSentMessage> {
      const messageId = ++nextMessageId
      statusUpdates.push({ chatId, payload })
      return { messageId, chatId }
    },
  }

  return {
    gateway,
    sentMessages,
    callbackAnswers,
    markupEdits,
    groupNotifications,
    statusUpdates,
  }
}

function getAllCallbackData(
  markup: TelegramInlineKeyboardMarkup | undefined,
): string[] {
  if (!markup) return []
  return markup.inline_keyboard.flat().map((btn) => btn.callback_data)
}

function parseCsvRows(csvContent: string): string[][] {
  const withoutBom = csvContent.startsWith('\uFEFF')
    ? csvContent.slice(1)
    : csvContent

  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < withoutBom.length; i += 1) {
    const ch = withoutBom[i]
    if (inQuotes) {
      if (ch === '"') {
        if (withoutBom[i + 1] === '"') {
          currentCell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        currentCell += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentCell)
      currentCell = ''
    } else if (ch === '\r' && withoutBom[i + 1] === '\n') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
      i += 1
    } else if (ch === '\n') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
    } else {
      currentCell += ch
    }
  }

  currentRow.push(currentCell)
  rows.push(currentRow)
  return rows
}

const instantSleep = async (_ms: number): Promise<void> => undefined

describe('Lampiran A — Rangkaian Uji Black-Box End-to-End (BB-01 s.d. BB-12) & Kesiapan Deploy', () => {
  const runId = crypto.randomBytes(4).toString('hex')
  const runTag = runId.toUpperCase()
  const testPassword = 'BlackBoxPass2027!'
  // Rentang ID Telegram khusus uji black-box agar tidak bertabrakan dengan seed demo maupun uji integrasi lain
  const baseTelegramUserId =
    820_000_000 + crypto.randomInt(1, 5_000_000) * 20

  let nextTelegramOffset = 0
  let updateCounter = 10_000
  let messageCounter = 20_000
  let manualTicketSeq = 0

  let db: Database
  let closeDb: DbModule['closeDb']
  let auth: AuthModule['auth']
  let getSessionUser: AuthGuardModule['getSessionUser']
  let requireAuthenticatedUser: AuthGuardModule['requireAuthenticatedUser']
  let requireManagerUser: AuthGuardModule['requireManagerUser']
  let HttpAuthError: AuthGuardModule['HttpAuthError']
  let healthRoute: HealthRouteModule['Route']
  let webhookRoute: WebhookRouteModule['Route']
  let exportRoute: ExportRouteModule['Route']

  const createdUserIds: string[] = []
  const createdInvitationIds: string[] = []
  const createdReporterIds: string[] = []
  const createdSessionIds: string[] = []
  const createdTicketIds: string[] = []

  function allocateTelegramUserId(): number {
    return baseTelegramUserId + nextTelegramOffset++
  }

  function makeTextUpdate(params: {
    userId: number
    text: string
    firstName?: string
    username?: string
  }): TelegramUpdate {
    return {
      update_id: updateCounter++,
      message: {
        message_id: messageCounter++,
        from: {
          id: params.userId,
          first_name: params.firstName ?? 'Karyawan',
          username: params.username,
        },
        chat: {
          id: params.userId,
          type: 'private',
        },
        text: params.text,
      },
    }
  }

  function makeCallbackUpdate(params: {
    userId: number
    data: string
    messageId: number
  }): TelegramUpdate {
    return {
      update_id: updateCounter++,
      callback_query: {
        id: `bb-cb-${updateCounter}`,
        from: {
          id: params.userId,
          first_name: 'Karyawan',
        },
        message: {
          message_id: params.messageId,
          chat: {
            id: params.userId,
            type: 'private',
          },
        },
        data: params.data,
      },
    }
  }

  async function seedActiveReporter(params: {
    fullName: string
    locationUnit: string
  }) {
    const telegramUserId = allocateTelegramUserId()
    const telegramUserIdStr = String(telegramUserId)

    const [reporter] = await db
      .insert(telegramReporters)
      .values({
        telegramUserId: telegramUserIdStr,
        telegramChatId: telegramUserIdStr,
        telegramUsername: `bb_${runId}_${nextTelegramOffset}`,
        fullName: params.fullName,
        locationUnit: params.locationUnit,
        onboardingState: 'active',
        isActive: true,
      })
      .returning()

    if (!reporter) {
      throw new Error('Gagal membuat pelapor uji black-box.')
    }
    createdReporterIds.push(reporter.id)
    return { reporter, telegramUserId }
  }

  async function seedScopedTicket(params: {
    reporterId: string
    reporterChatId: string
    status?: TicketStatus
    triageMode?: TriageMode
    kategori: TicketCategory | null
    dampak: ImpactLevel | null
    urgensi: UrgencyLevel | null
    prioritas: PriorityLevel
    ringkasanMasalah: string
    jumlahKlarifikasi?: number
    isCorrected?: boolean
    createdAt?: Date
    resolvedAt?: Date | null
    snapshots?: Array<{
      stage: 'first_message' | 'post_clarification'
      roundNumber: number
      kategori: TicketCategory
      dampak: ImpactLevel
      urgensi: UrgencyLevel
      prioritas: PriorityLevel
      createdAt: Date
    }>
  }) {
    manualTicketSeq += 1
    const ticketCode = `TKT-BB${runTag.slice(0, 6)}-${String(manualTicketSeq).padStart(2, '0')}`
    const createdAt = params.createdAt ?? new Date()
    const clarificationCount = params.jumlahKlarifikasi ?? 0

    const [sess] = await db
      .insert(triageSessions)
      .values({
        reporterId: params.reporterId,
        telegramChatId: params.reporterChatId,
        status: 'completed',
        clarificationCount,
        conversationMessages: [
          {
            role: 'user',
            text: `Pesan uji ${ticketCode}: ${params.ringkasanMasalah}`,
            timestamp: createdAt.toISOString(),
          },
        ],
        triageMode: params.triageMode ?? 'llm_auto',
        draftKategori: params.kategori,
        draftDampak: params.dampak,
        draftUrgensi: params.urgensi,
        draftPrioritas: params.prioritas,
        draftRingkasan: params.ringkasanMasalah,
        draftAlasan: 'Alasan triase uji black-box.',
        createdAt,
        updatedAt: createdAt,
        completedAt: createdAt,
      })
      .returning()

    if (!sess) {
      throw new Error('Gagal membuat sesi uji black-box.')
    }
    createdSessionIds.push(sess.id)

    const [ticket] = await db
      .insert(tickets)
      .values({
        ticketCode,
        sessionId: sess.id,
        reporterId: params.reporterId,
        status: params.status ?? 'open',
        triageMode: params.triageMode ?? 'llm_auto',
        kategori: params.kategori,
        dampak: params.dampak,
        urgensi: params.urgensi,
        prioritas: params.prioritas,
        ringkasanMasalah: params.ringkasanMasalah,
        alasanTriase: 'Alasan triase uji black-box.',
        pesanAwal: `Pesan uji ${ticketCode}`,
        transkripLengkap: `Pelapor: Pesan uji ${ticketCode}`,
        jumlahKlarifikasi: clarificationCount,
        isCorrected: params.isCorrected ?? false,
        createdAt,
        resolvedAt: params.resolvedAt ?? null,
        updatedAt: params.resolvedAt ?? createdAt,
      })
      .returning()

    if (!ticket) {
      throw new Error('Gagal membuat tiket uji black-box.')
    }
    createdTicketIds.push(ticket.id)

    if (params.snapshots && params.snapshots.length > 0) {
      await db.insert(triageSnapshots).values(
        params.snapshots.map((snap) => ({
          sessionId: sess.id,
          ticketId: ticket.id,
          stage: snap.stage,
          roundNumber: snap.roundNumber,
          modelName: 'gemini-2.5-flash',
          kategori: snap.kategori,
          dampak: snap.dampak,
          urgensi: snap.urgensi,
          prioritas: snap.prioritas,
          butuhKlarifikasi: snap.stage === 'first_message',
          pertanyaanKlarifikasi:
            snap.stage === 'first_message'
              ? 'Berapa pengguna yang terdampak gangguan ini?'
              : null,
          ringkasanMasalah: params.ringkasanMasalah,
          alasanSingkat: 'Snapshot uji black-box.',
          latencyMs: 280,
          createdAt: snap.createdAt,
        })),
      )
    }

    return ticket
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        'DATABASE_URL tidak ditemukan di lingkungan uji (pastikan web/.env terkonfigurasi).',
      )
    }

    const [
      dbMod,
      authMod,
      guardMod,
      healthMod,
      webhookMod,
      exportMod,
    ] = await Promise.all([
      import('#/db'),
      import('#/lib/auth'),
      import('#/server/auth-guard'),
      import('#/routes/api/health'),
      import('#/routes/api/telegram/webhook'),
      import('#/routes/api/reports/export'),
    ])

    db = dbMod.db
    closeDb = dbMod.closeDb
    auth = authMod.auth
    getSessionUser = guardMod.getSessionUser
    requireAuthenticatedUser = guardMod.requireAuthenticatedUser
    requireManagerUser = guardMod.requireManagerUser
    HttpAuthError = guardMod.HttpAuthError
    healthRoute = healthMod.Route
    webhookRoute = webhookMod.Route
    exportRoute = exportMod.Route

    await dbMod.pool.query('SELECT 1')
  })

  afterAll(async () => {
    if (!db) return

    // Kumpulkan seluruh sesi dan tiket milik pelapor uji ini agar data demo tetap utuh sepenuhnya
    const allSessionIds = new Set<string>(createdSessionIds)
    const allTicketIds = new Set<string>(createdTicketIds)

    if (createdReporterIds.length > 0) {
      const reporterSessions = await db
        .select({ id: triageSessions.id })
        .from(triageSessions)
        .where(inArray(triageSessions.reporterId, createdReporterIds))
      for (const row of reporterSessions) {
        allSessionIds.add(row.id)
      }

      const reporterTickets = await db
        .select({ id: tickets.id })
        .from(tickets)
        .where(inArray(tickets.reporterId, createdReporterIds))
      for (const row of reporterTickets) {
        allTicketIds.add(row.id)
      }
    }

    const sessionIdList = Array.from(allSessionIds)
    const ticketIdList = Array.from(allTicketIds)

    if (ticketIdList.length > 0) {
      await db
        .delete(ticketCorrections)
        .where(inArray(ticketCorrections.ticketId, ticketIdList))
    }

    if (sessionIdList.length > 0 || ticketIdList.length > 0) {
      const errorConditions = []
      if (sessionIdList.length > 0) {
        errorConditions.push(inArray(systemErrorLogs.sessionId, sessionIdList))
      }
      if (ticketIdList.length > 0) {
        errorConditions.push(inArray(systemErrorLogs.ticketId, ticketIdList))
      }
      const errorWhere =
        errorConditions.length === 1
          ? errorConditions[0]
          : or(...errorConditions)
      if (errorWhere) {
        await db.delete(systemErrorLogs).where(errorWhere)
      }

      const snapshotConditions = []
      if (sessionIdList.length > 0) {
        snapshotConditions.push(
          inArray(triageSnapshots.sessionId, sessionIdList),
        )
      }
      if (ticketIdList.length > 0) {
        snapshotConditions.push(inArray(triageSnapshots.ticketId, ticketIdList))
      }
      const snapshotWhere =
        snapshotConditions.length === 1
          ? snapshotConditions[0]
          : or(...snapshotConditions)
      if (snapshotWhere) {
        await db.delete(triageSnapshots).where(snapshotWhere)
      }
    }

    if (ticketIdList.length > 0) {
      await db.delete(tickets).where(inArray(tickets.id, ticketIdList))
    }
    if (sessionIdList.length > 0) {
      await db
        .delete(triageSessions)
        .where(inArray(triageSessions.id, sessionIdList))
    }
    if (createdReporterIds.length > 0) {
      await db
        .delete(telegramReporters)
        .where(inArray(telegramReporters.id, createdReporterIds))
    }
    if (createdInvitationIds.length > 0) {
      await db
        .delete(invitations)
        .where(inArray(invitations.id, createdInvitationIds))
    }
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
    }

    if (closeDb) {
      await closeDb()
    }
  })

  describe('Health Check Endpoint (GET /api/health)', () => {
    it('mengembalikan HTTP 200 saat PostgreSQL terhubung dan HTTP 503 saat kueri basis data gagal', async () => {
      const getHandler = getRouteHandler(healthRoute, 'GET')

      const okResponse = await getHandler({
        request: new Request('http://127.0.0.1:3000/api/health', {
          method: 'GET',
        }),
      })
      expect(okResponse.status).toBe(200)
      const okBody = (await okResponse.json()) as {
        status: string
        database: string
        timestamp: string
      }
      expect(okBody.status).toBe('ok')
      expect(okBody.database).toBe('connected')
      expect(Number.isNaN(Date.parse(okBody.timestamp))).toBe(false)

      const executeSpy = vi
        .spyOn(db, 'execute')
        .mockRejectedValueOnce(new Error('Simulated PostgreSQL outage'))
      const loggerSpy = vi
        .spyOn(logger, 'error')
        .mockImplementation(() => undefined)

      try {
        const failResponse = await getHandler({
          request: new Request('http://127.0.0.1:3000/api/health', {
            method: 'GET',
          }),
        })
        expect(failResponse.status).toBe(503)
        const failBody = (await failResponse.json()) as {
          status: string
          database: string
          timestamp: string
        }
        expect(failBody.status).toBe('degraded')
        expect(failBody.database).toBe('disconnected')
        expect(Number.isNaN(Date.parse(failBody.timestamp))).toBe(false)
        expect(loggerSpy).toHaveBeenCalledTimes(1)
      } finally {
        executeSpy.mockRestore()
        loggerSpy.mockRestore()
      }
    })
  })

  describe('BB-01: Kanal Telegram Bot (Karyawan) — secret valid & pembukaan sesi PostgreSQL', () => {
    it('memverifikasi secret token valid, menerima pesan informal karyawan, dan membuka sesi baru pada PostgreSQL', async () => {
      const webhookSecret = `secret-bb01-${runId}`
      expect(verifyWebhookSecret(webhookSecret, webhookSecret)).toBe(true)

      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: `Agus Pratama ${runId}`,
        locationUnit: 'Site Proyek Bali Utara',
      })

      const informalMessage =
        'Min, wifi di ruang teknik site utara lemot parah dari pagi nih, tolong dicek dong'
      const rawPayload = makeTextUpdate({
        userId: telegramUserId,
        text: informalMessage,
        firstName: 'Agus',
      })

      const parsedUpdate = telegramUpdateSchema.safeParse(rawPayload)
      expect(parsedUpdate.success).toBe(true)
      if (!parsedUpdate.success) return

      const fakeTg = createFakeTelegramGateway()
      const runner = createTriageRunner({
        caller: async () =>
          JSON.stringify({
            kategori: 'jaringan',
            dampak: 'Sedang',
            urgensi: 'Sedang',
            butuh_klarifikasi: true,
            pertanyaan_klarifikasi:
              'Apakah gangguan Wi-Fi ini memengaruhi seluruh rekan di ruang teknik dan ada tenggat hari ini?',
            ringkasan_masalah: 'Koneksi Wi-Fi di ruang teknik site utara sangat lambat.',
            alasan_singkat:
              'Gangguan jaringan lokal dilaporkan informal; cakupan dampak dan tenggat perlu dipastikan.',
          }),
        sleep: instantSleep,
      })

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: runner,
        itGroupId: '-100999001',
      })

      await handler.handleUpdate(parsedUpdate.data)

      const sessions = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.reporterId, reporter.id))
      expect(sessions).toHaveLength(1)
      expect(sessions[0]?.telegramChatId).toBe(String(telegramUserId))
      expect(sessions[0]?.status).toBe('awaiting_clarification')
      expect(sessions[0]?.conversationMessages[0]?.role).toBe('user')
      expect(sessions[0]?.conversationMessages[0]?.text).toBe(informalMessage)
      expect(fakeTg.sentMessages).toHaveLength(1)
    })
  })

  describe('BB-02: Keamanan Webhook Telegram — penolakan secret kosong atau tidak valid (401)', () => {
    it('menolak permintaan webhook tanpa secret atau dengan secret salah (HTTP 401) tanpa membuka sesi baru', async () => {
      const expectedSecret = `secret-bb02-${runId}`

      expect(verifyWebhookSecret(null, expectedSecret)).toBe(false)
      expect(verifyWebhookSecret('', expectedSecret)).toBe(false)
      expect(verifyWebhookSecret(`wrong-bb02-${runId}`, expectedSecret)).toBe(
        false,
      )
      expect(verifyWebhookSecret('beda-panjang', expectedSecret)).toBe(false)
      expect(verifyWebhookSecret(expectedSecret, '')).toBe(false)

      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: `Rina Kartika ${runId}`,
        locationUnit: 'Head Office — SDM',
      })

      const postHandler = getRouteHandler(webhookRoute, 'POST')
      const previousSecret = process.env.TELEGRAM_WEBHOOK_SECRET
      const warnSpy = vi
        .spyOn(logger, 'warn')
        .mockImplementation(() => undefined)

      try {
        process.env.TELEGRAM_WEBHOOK_SECRET = expectedSecret
        const bodyJson = JSON.stringify(
          makeTextUpdate({
            userId: telegramUserId,
            text: 'Percobaan kirim pesan tanpa otorisasi webhook',
          }),
        )

        const missingHeaderRes = await postHandler({
          request: new Request('http://127.0.0.1:3000/api/telegram/webhook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyJson,
          }),
        })
        expect(missingHeaderRes.status).toBe(401)
        const missingBody = (await missingHeaderRes.json()) as {
          ok: boolean
          error: string
        }
        expect(missingBody).toEqual({ ok: false, error: 'Unauthorized' })

        const invalidHeaderRes = await postHandler({
          request: new Request('http://127.0.0.1:3000/api/telegram/webhook', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-telegram-bot-api-secret-token': 'token-salah-total',
            },
            body: bodyJson,
          }),
        })
        expect(invalidHeaderRes.status).toBe(401)
        const invalidBody = (await invalidHeaderRes.json()) as {
          ok: boolean
          error: string
        }
        expect(invalidBody).toEqual({ ok: false, error: 'Unauthorized' })
      } finally {
        if (previousSecret === undefined) {
          delete process.env.TELEGRAM_WEBHOOK_SECRET
        } else {
          process.env.TELEGRAM_WEBHOOK_SECRET = previousSecret
        }
        warnSpy.mockRestore()
      }

      const sessionsAfterRejected = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.reporterId, reporter.id))
      expect(sessionsAfterRejected).toHaveLength(0)
    })
  })

  describe('BB-03: Mesin Triase LLM (Laporan Lengkap) — JSON 7 bidang valid langsung ke draf tanpa klarifikasi', () => {
    it('memvalidasi 7 bidang JSON pada server dan langsung menampilkan ringkasan draf tiket tanpa pertanyaan klarifikasi', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: `Hendra Wijaya ${runId}`,
        locationUnit: 'Site Proyek Jembatan Timur',
      })

      const sevenFieldPayload = {
        kategori: 'jaringan',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        butuh_klarifikasi: false,
        pertanyaan_klarifikasi: null,
        ringkasan_masalah:
          'Koneksi internet utama Site Proyek Jembatan Timur mati total sejak pagi.',
        alasan_singkat:
          'Seluruh tim site terputus dari server proyek menjelang tenggat laporan harian pukul 15.00 tanpa cadangan.',
      }

      // Pastikan seluruh 7 bidang lolos skema Zod sisi server
      expect(llmTriageOutputSchema.safeParse(sevenFieldPayload).success).toBe(
        true,
      )

      const fakeTg = createFakeTelegramGateway()
      const runner = createTriageRunner({
        model: 'gemini-2.5-flash',
        caller: async () => JSON.stringify(sevenFieldPayload),
        sleep: instantSleep,
      })

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: runner,
        itGroupId: '-100999001',
      })

      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Min internet utama di Site Jembatan Timur mati total dari jam 8 pagi, seluruh tim 15 orang gak bisa upload laporan progres ke server padahal deadline jam 3 sore ini dan tidak ada koneksi cadangan.',
        }),
      )

      const [createdSession] = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.reporterId, reporter.id))
      expect(createdSession).toBeDefined()
      expect(createdSession?.status).toBe('awaiting_confirmation')
      expect(createdSession?.clarificationCount).toBe(0)
      expect(createdSession?.draftKategori).toBe('jaringan')
      expect(createdSession?.draftDampak).toBe('Tinggi')
      expect(createdSession?.draftUrgensi).toBe('Tinggi')
      expect(createdSession?.draftPrioritas).toBe('P1')

      const snapshots = await db
        .select()
        .from(triageSnapshots)
        .where(eq(triageSnapshots.sessionId, createdSession.id))
      expect(snapshots).toHaveLength(1)
      expect(snapshots[0]?.stage).toBe('first_message')
      expect(snapshots[0]?.butuhKlarifikasi).toBe(false)
      expect(snapshots[0]?.pertanyaanKlarifikasi).toBeNull()

      expect(fakeTg.sentMessages).toHaveLength(1)
      const draftMsg = fakeTg.sentMessages[0]
      expect(draftMsg?.text).toContain('Ringkasan Draf Tiket')
      expect(draftMsg?.text).toContain('P1 — Kritis')
      expect(draftMsg?.text).not.toContain('Pertanyaan Klarifikasi')

      const callbackDatas = getAllCallbackData(draftMsg?.options?.replyMarkup)
      expect(callbackDatas.some((d) => d.startsWith('triage:confirm:'))).toBe(
        true,
      )
      expect(callbackDatas.some((d) => d.startsWith('triage:add_note:'))).toBe(
        true,
      )
      expect(callbackDatas.some((d) => d.startsWith('triage:cancel:'))).toBe(
        true,
      )
    })
  })

  describe('BB-04: Mesin Triase dan Alur Klarifikasi — batas 2 putaran & snapshot berpasangan', () => {
    it('mengajukan 1 pertanyaan per putaran, menggabungkan riwayat percakapan, menghentikan klarifikasi setelah 2 putaran, dan merekam snapshot first_message + post_clarification', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: `Siti Aminah ${runId}`,
        locationUnit: 'Head Office — Keuangan',
      })

      const fakeTg = createFakeTelegramGateway()
      const capturedPrompts: string[] = []
      let callIndex = 0

      const caller: GeminiContentCaller = async (
        request: GeminiGenerateRequest,
      ) => {
        capturedPrompts.push(request.userPrompt)
        callIndex += 1

        if (callIndex === 1) {
          return JSON.stringify({
            kategori: 'printer',
            dampak: 'Rendah',
            urgensi: 'Rendah',
            butuh_klarifikasi: true,
            pertanyaan_klarifikasi:
              'Apakah printer tersebut dipakai bersama satu divisi atau perangkat pribadi?',
            ringkasan_masalah: 'Printer di ruangan keuangan tidak bisa mencetak.',
            alasan_singkat: 'Informasi cakupan pengguna dan tenggat belum tersedia.',
          })
        }
        if (callIndex === 2) {
          return JSON.stringify({
            kategori: 'printer',
            dampak: 'Sedang',
            urgensi: 'Sedang',
            butuh_klarifikasi: true,
            pertanyaan_klarifikasi:
              'Apakah dokumen yang perlu dicetak memiliki tenggat hari ini?',
            ringkasan_masalah:
              'Printer bersama divisi keuangan gagal mencetak dokumen.',
            alasan_singkat:
              'Perangkat bersama satu divisi terdampak; tenggat pekerjaan masih perlu dipastikan.',
          })
        }
        // Simulasi LLM tetap meminta klarifikasi ke-3 agar pembatasan keras 2 putaran sisi server teruji
        return JSON.stringify({
          kategori: 'printer',
          dampak: 'Sedang',
          urgensi: 'Tinggi',
          butuh_klarifikasi: true,
          pertanyaan_klarifikasi: 'Apakah lampu indikator merah berkedip di printer?',
          ringkasan_masalah:
            'Printer bersama divisi keuangan macet menjelang cetak faktur pajak sore ini.',
          alasan_singkat:
            'Satu divisi terdampak menjelang tenggat faktur pajak hari yang sama.',
        })
      }

      const runner = createTriageRunner({
        model: 'gemini-2.5-flash',
        caller,
        sleep: instantSleep,
      })
      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: runner,
        itGroupId: '-100999001',
      })

      // Putaran 0: laporan ambigu singkat -> klarifikasi 1/2
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Min printer error nih',
        }),
      )
      expect(fakeTg.sentMessages[0]?.text).toContain(
        `Pertanyaan Klarifikasi (1/${MAX_CLARIFICATION_ROUNDS}):`,
      )

      // Putaran 1: balasan pertama -> klarifikasi 2/2
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Dipakai bareng satu ruangan keuangan',
        }),
      )
      expect(fakeTg.sentMessages[1]?.text).toContain(
        `Pertanyaan Klarifikasi (2/${MAX_CLARIFICATION_ROUNDS}):`,
      )
      expect(capturedPrompts[1]).toContain('Min printer error nih')
      expect(capturedPrompts[1]).toContain('Dipakai bareng satu ruangan keuangan')

      // Putaran 2: balasan kedua -> server wajib memutus klarifikasi dan langsung mengirim kartu draf
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Iya urgent harus cetak faktur pajak jam 4 sore ini',
        }),
      )
      expect(capturedPrompts[2]).toContain('BATAS MAKSIMAL KLARIFIKASI TERCAPAI')
      expect(capturedPrompts[2]).toContain(
        'Iya urgent harus cetak faktur pajak jam 4 sore ini',
      )

      const draftMsg = fakeTg.sentMessages[2]
      expect(draftMsg?.text).toContain('Ringkasan Draf Tiket')
      expect(draftMsg?.text).toContain('P2 — Tinggi')
      expect(draftMsg?.text).toContain('batas maksimal')

      const [sessionRow] = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.reporterId, reporter.id))
      expect(sessionRow?.status).toBe('awaiting_confirmation')
      expect(sessionRow?.clarificationCount).toBe(MAX_CLARIFICATION_ROUNDS)

      const snapshots = await db
        .select()
        .from(triageSnapshots)
        .where(eq(triageSnapshots.sessionId, sessionRow.id))
        .orderBy(asc(triageSnapshots.roundNumber), asc(triageSnapshots.createdAt))

      expect(snapshots).toHaveLength(3)
      expect(snapshots[0]?.stage).toBe('first_message')
      expect(snapshots[0]?.prioritas).toBe('P4')
      expect(snapshots[0]?.butuhKlarifikasi).toBe(true)

      expect(snapshots[1]?.stage).toBe('post_clarification')
      expect(snapshots[1]?.prioritas).toBe('P3')

      expect(snapshots[2]?.stage).toBe('post_clarification')
      expect(snapshots[2]?.prioritas).toBe('P2')
      expect(snapshots[2]?.butuhKlarifikasi).toBe(false)
      expect(snapshots[2]?.pertanyaanKlarifikasi).toBeNull()
    })
  })

  describe('BB-05: Matriks Prioritas Deterministik — seluruh 9 kombinasi ITIL 4 (Tabel 2.2)', () => {
    const itilMatrixCases: ReadonlyArray<{
      dampak: ImpactLevel
      urgensi: UrgencyLevel
      expected: PriorityLevel
    }> = [
      { dampak: 'Tinggi', urgensi: 'Tinggi', expected: 'P1' },
      { dampak: 'Tinggi', urgensi: 'Sedang', expected: 'P2' },
      { dampak: 'Tinggi', urgensi: 'Rendah', expected: 'P3' },
      { dampak: 'Sedang', urgensi: 'Tinggi', expected: 'P2' },
      { dampak: 'Sedang', urgensi: 'Sedang', expected: 'P3' },
      { dampak: 'Sedang', urgensi: 'Rendah', expected: 'P4' },
      { dampak: 'Rendah', urgensi: 'Tinggi', expected: 'P3' },
      { dampak: 'Rendah', urgensi: 'Sedang', expected: 'P4' },
      { dampak: 'Rendah', urgensi: 'Rendah', expected: 'P4' },
    ]

    it('memetakan seluruh 9 kombinasi Dampak x Urgensi secara deterministik ke P1–P4 sesuai Tabel 2.2', () => {
      expect(itilMatrixCases).toHaveLength(9)

      for (const testCase of itilMatrixCases) {
        expect(computeItilPriority(testCase.dampak, testCase.urgensi)).toBe(
          testCase.expected,
        )

        const evaluated = evaluateServerTriagePolicy(
          {
            kategori: 'software',
            dampak: testCase.dampak,
            urgensi: testCase.urgensi,
            butuh_klarifikasi: false,
            pertanyaan_klarifikasi: null,
            ringkasan_masalah: `Uji matriks ${testCase.dampak} x ${testCase.urgensi}`,
            alasan_singkat: 'Verifikasi deterministik matriks ITIL 4.',
          },
          0,
        )
        expect(evaluated.prioritas).toBe(testCase.expected)
      }

      // Nilai enum di luar rubrik wajib ditolak oleh validasi sisi server
      expect(() =>
        evaluateServerTriagePolicy(
          {
            kategori: 'software',
            dampak: 'Kritis',
            urgensi: 'Tinggi',
            butuh_klarifikasi: false,
            pertanyaan_klarifikasi: null,
            ringkasan_masalah: 'Label dampak tidak valid.',
            alasan_singkat: 'Harus gagal validasi Zod.',
          },
          0,
        ),
      ).toThrow()
    })
  })

  describe('BB-06: Konfirmasi dan Simpan Tiket (Karyawan) — nomor unik TKT-YYYY-xxxx, tautan snapshot & grup IT', () => {
    it('menyimpan tiket unik TKT-YYYY-xxxx saat tombol konfirmasi ditekan, menautkan kedua snapshot, membalas pelapor, dan memberi notifikasi grup IT', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: `Made Suryawan ${runId}`,
        locationUnit: 'Site Proyek Konstruksi C',
      })

      const fakeTg = createFakeTelegramGateway()
      let step = 0
      const runner = createTriageRunner({
        caller: async () => {
          step += 1
          if (step === 1) {
            return JSON.stringify({
              kategori: 'akun',
              dampak: 'Rendah',
              urgensi: 'Sedang',
              butuh_klarifikasi: true,
              pertanyaan_klarifikasi:
                'Apakah kendala login ERP ini memiliki tenggat pengiriman dokumen hari ini?',
              ringkasan_masalah: 'Akun ERP karyawan terkunci saat login.',
              alasan_singkat: 'Tenggat pekerjaan belum disebutkan pada pesan awal.',
            })
          }
          return JSON.stringify({
            kategori: 'akun',
            dampak: 'Rendah',
            urgensi: 'Tinggi',
            butuh_klarifikasi: false,
            pertanyaan_klarifikasi: null,
            ringkasan_masalah:
              'Akun ERP pelapor terkunci menjelang input penawaran tender hari ini.',
            alasan_singkat:
              'Satu pengguna terdampak dengan tenggat tender hari yang sama tanpa workaround.',
          })
        },
        sleep: instantSleep,
      })

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: runner,
        itGroupId: '-100888777',
      })

      // Pesan awal -> klarifikasi 1 -> balasan -> kartu konfirmasi draf
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Min akun ERP saya gak bisa login nih',
        }),
      )
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Harus input penawaran tender siang ini jam 1',
        }),
      )

      const draftMsg = fakeTg.sentMessages[1]
      expect(draftMsg?.text).toContain('Ringkasan Draf Tiket')
      const confirmCallback = getAllCallbackData(
        draftMsg?.options?.replyMarkup,
      ).find((data) => data.startsWith('triage:confirm:'))
      expect(confirmCallback).toBeDefined()
      const parsedCallback = parseTriageCallbackData(confirmCallback)
      expect(parsedCallback).not.toBeNull()
      const sessionId = parsedCallback!.sessionId

      // Tekan tombol inline Konfirmasi Kirim
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: confirmCallback!,
          messageId: draftMsg.messageId,
        }),
      )

      const [ticketRow] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.sessionId, sessionId))
      expect(ticketRow).toBeDefined()
      expect(ticketRow?.ticketCode).toMatch(/^TKT-\d{4}-\d{4,}$/)
      expect(ticketRow?.status).toBe('open')
      expect(ticketRow?.triageMode).toBe('llm_auto')
      expect(ticketRow?.prioritas).toBe('P3')
      expect(ticketRow?.jumlahKlarifikasi).toBe(1)

      const linkedSnapshots = await db
        .select()
        .from(triageSnapshots)
        .where(eq(triageSnapshots.sessionId, sessionId))
        .orderBy(asc(triageSnapshots.roundNumber))
      expect(linkedSnapshots.map((s) => s.stage)).toEqual([
        'first_message',
        'post_clarification',
      ])
      expect(linkedSnapshots.every((s) => s.ticketId === ticketRow.id)).toBe(
        true,
      )

      // Balasan nomor tiket ke pelapor & notifikasi grup IT
      expect(fakeTg.sentMessages[2]?.text).toContain(ticketRow.ticketCode)
      expect(fakeTg.groupNotifications).toHaveLength(1)
      expect(fakeTg.groupNotifications[0]?.text).toContain('[TIKET BARU]')
      expect(fakeTg.groupNotifications[0]?.text).toContain(ticketRow.ticketCode)
      expect(fakeTg.groupNotifications[0]?.text).toContain(reporter.fullName)
      expect(ticketRow.telegramGroupMessageId).toBe(
        String(fakeTg.groupNotifications[0]?.messageId),
      )

      // Tekan tombol konfirmasi ulang harus idempoten (tidak membuat tiket ganda)
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: confirmCallback!,
          messageId: draftMsg.messageId,
        }),
      )
      const ticketsAfterDoubleClick = await db
        .select()
        .from(tickets)
        .where(eq(tickets.reporterId, reporter.id))
      expect(ticketsAfterDoubleClick).toHaveLength(1)

      // Laporan kedua yang dikonfirmasi wajib memperoleh nomor tiket unik berbeda
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Min tolong bantu reset akun VPN proyek untuk kirim laporan siang ini',
        }),
      )
      const secondDraftMsg = fakeTg.sentMessages[3]
      const secondConfirm = getAllCallbackData(
        secondDraftMsg?.options?.replyMarkup,
      ).find((data) => data.startsWith('triage:confirm:'))
      expect(secondConfirm).toBeDefined()
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: secondConfirm!,
          messageId: secondDraftMsg.messageId,
        }),
      )

      const allReporterTickets = await db
        .select({ ticketCode: tickets.ticketCode })
        .from(tickets)
        .where(eq(tickets.reporterId, reporter.id))
      expect(allReporterTickets).toHaveLength(2)
      expect(allReporterTickets[0]?.ticketCode).not.toBe(
        allReporterTickets[1]?.ticketCode,
      )
    })
  })

  describe('BB-07: Pemantauan Status Tiket (Karyawan) — pembaruan status staf, notifikasi & perintah /status', () => {
    it('mengirim notifikasi perubahan status ke pelapor dan menampilkan status terbaru saat pelapor mengirim /status', async () => {
      const staff = await createWebUser(db, {
        name: `Staf BB07 ${runId}`,
        email: `bb07-staff-${runId}@ptxyz.test`,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(staff.id)

      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: `Putu Mahendra ${runId}`,
        locationUnit: 'Head Office — Pengadaan',
      })

      const ticket = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'software',
        dampak: 'Sedang',
        urgensi: 'Sedang',
        prioritas: 'P3',
        ringkasanMasalah: `Aplikasi pengadaan gagal ekspor PDF ${runId}`,
      })

      const fakeTg = createFakeTelegramGateway()
      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: async () => {
          throw new Error('Perintah /status tidak boleh memanggil LLM')
        },
      })

      // 1) Staf memperbarui status ke in_progress + kirim notifikasi otomatis
      const inProgressRes = await updateTicketStatus(db, {
        ticketId: ticket.id,
        status: 'in_progress',
        assignedToId: staff.id,
        catatanPenyelesaian: 'Sedang memeriksa modul PDF pada server aplikasi.',
        actorUserId: staff.id,
      })
      expect(inProgressRes.statusChanged).toBe(true)

      const notifInProgress = await notifyReporterStatusChange(
        {
          chatId: inProgressRes.telegramChatId,
          ticketCode: inProgressRes.ticket.ticketCode,
          ringkasanMasalah: inProgressRes.ticket.ringkasanMasalah,
          oldStatus: inProgressRes.oldStatus,
          newStatus: inProgressRes.newStatus,
          catatanPenyelesaian: inProgressRes.ticket.catatanPenyelesaian,
        },
        { gateway: fakeTg.gateway },
      )
      expect(notifInProgress.sent).toBe(true)
      expect(fakeTg.statusUpdates[0]?.payload.ticketCode).toBe(
        ticket.ticketCode,
      )
      expect(fakeTg.statusUpdates[0]?.payload.newStatus).toBe('in_progress')

      // Pelapor menjalankan /status -> menampilkan [Diproses]
      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: '/status' }),
      )
      const statusMsg1 = fakeTg.sentMessages[0]?.text ?? ''
      expect(statusMsg1).toContain(ticket.ticketCode)
      expect(statusMsg1).toContain('[Diproses]')
      expect(statusMsg1).toContain('Sedang memeriksa modul PDF')

      // 2) Staf menyelesaikan tiket -> /status menampilkan [Selesai]
      const resolvedRes = await updateTicketStatus(db, {
        ticketId: ticket.id,
        status: 'resolved',
        catatanPenyelesaian: 'Pustaka PDF diperbarui dan ekspor sudah normal.',
        actorUserId: staff.id,
      })
      expect(resolvedRes.statusChanged).toBe(true)

      await notifyReporterStatusChange(
        {
          chatId: resolvedRes.telegramChatId,
          ticketCode: resolvedRes.ticket.ticketCode,
          ringkasanMasalah: resolvedRes.ticket.ringkasanMasalah,
          oldStatus: resolvedRes.oldStatus,
          newStatus: resolvedRes.newStatus,
          catatanPenyelesaian: resolvedRes.ticket.catatanPenyelesaian,
        },
        { gateway: fakeTg.gateway },
      )

      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: '/status' }),
      )
      const statusMsg2 = fakeTg.sentMessages[1]?.text ?? ''
      expect(statusMsg2).toContain(ticket.ticketCode)
      expect(statusMsg2).toContain('[Selesai]')
      expect(statusMsg2).toContain('ekspor sudah normal')
    })
  })

  describe('BB-08: Antrean Dasbor Tiket (IT Support) — penyaringan kategori/prioritas/status & urutan P1 -> P4', () => {
    it('menyaring antrean berdasarkan kategori, prioritas, dan status serta mengurutkan P1 -> P2 -> P3 -> P4', async () => {
      const queueTag = `QBB08-${runId}`
      const { reporter } = await seedActiveReporter({
        fullName: `Dian Permata ${runId}`,
        locationUnit: 'Head Office — Operasional',
      })

      const baseMs = Date.UTC(2026, 11, 1, 8, 0, 0)
      // Sengaja dimasukkan tidak berurut agar urutan P1 -> P4 benar-benar diuji oleh kueri SQL
      const tktP4 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'resolved',
        kategori: 'software',
        dampak: 'Rendah',
        urgensi: 'Rendah',
        prioritas: 'P4',
        ringkasanMasalah: `Instalasi viewer CAD ${queueTag}`,
        createdAt: new Date(baseMs + 40_000),
      })
      const tktP3 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'hardware',
        dampak: 'Sedang',
        urgensi: 'Sedang',
        prioritas: 'P3',
        ringkasanMasalah: `Adaptor monitor ruang rapat rusak ${queueTag}`,
        createdAt: new Date(baseMs + 30_000),
      })
      const tktP2 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'in_progress',
        kategori: 'printer',
        dampak: 'Sedang',
        urgensi: 'Tinggi',
        prioritas: 'P2',
        ringkasanMasalah: `Printer plotter A1 macet ${queueTag}`,
        createdAt: new Date(baseMs + 20_000),
      })
      const tktP1 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'jaringan',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        prioritas: 'P1',
        ringkasanMasalah: `Router utama lantai 3 mati total ${queueTag}`,
        createdAt: new Date(baseMs + 10_000),
      })

      const allOrdered = await listTickets(db, { search: queueTag })
      expect(allOrdered.items.map((item) => item.id)).toEqual([
        tktP1.id,
        tktP2.id,
        tktP3.id,
        tktP4.id,
      ])

      const byCategory = await listTickets(db, {
        kategori: 'printer',
        search: queueTag,
      })
      expect(byCategory.items.map((item) => item.id)).toEqual([tktP2.id])

      const byPriority = await listTickets(db, {
        prioritas: 'P1',
        search: queueTag,
      })
      expect(byPriority.items.map((item) => item.id)).toEqual([tktP1.id])

      const byStatus = await listTickets(db, {
        status: 'resolved',
        search: queueTag,
      })
      expect(byStatus.items.map((item) => item.id)).toEqual([tktP4.id])

      const combinedFilter = await listTickets(db, {
        kategori: 'hardware',
        prioritas: 'P3',
        status: 'open',
        search: queueTag,
      })
      expect(combinedFilter.items.map((item) => item.id)).toEqual([tktP3.id])
    })
  })

  describe('BB-09: Koreksi Triase dan Status (IT Support) — hitung ulang ITIL, log audit & status', () => {
    it('menghitung ulang prioritas ITIL secara deterministik, mencatat log ticket_corrections, menandai isCorrected=true, dan memperbarui status beserta notifikasi', async () => {
      const staff = await createWebUser(db, {
        name: `Staf BB09 ${runId}`,
        email: `bb09-staff-${runId}@ptxyz.test`,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(staff.id)

      const { reporter } = await seedActiveReporter({
        fullName: `Bagus Setiawan ${runId}`,
        locationUnit: 'Head Office — Akuntansi',
      })

      const ticket = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'software',
        dampak: 'Rendah',
        urgensi: 'Rendah',
        prioritas: 'P4',
        ringkasanMasalah: `Server akuntansi tidak merespons seluruh divisi ${runId}`,
      })

      const detailBefore = await getTicketDetail(db, ticket.id)
      expect(detailBefore?.ticket.prioritas).toBe('P4')
      expect(detailBefore?.ticket.isCorrected).toBe(false)

      const corrected = await correctTicketTriage(db, {
        ticketId: ticket.id,
        kategori: 'jaringan',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        catatanKoreksi:
          'Hasil pemeriksaan lapangan menunjukkan switch inti divisi akuntansi putus total.',
        actorUserId: staff.id,
      })

      expect(corrected.ticket.kategori).toBe('jaringan')
      expect(corrected.ticket.dampak).toBe('Tinggi')
      expect(corrected.ticket.urgensi).toBe('Tinggi')
      expect(corrected.ticket.prioritas).toBe('P1')
      expect(corrected.ticket.isCorrected).toBe(true)

      const auditRows = await db
        .select()
        .from(ticketCorrections)
        .where(eq(ticketCorrections.ticketId, ticket.id))
      expect(auditRows).toHaveLength(1)
      expect(auditRows[0]?.oldKategori).toBe('software')
      expect(auditRows[0]?.newKategori).toBe('jaringan')
      expect(auditRows[0]?.oldPrioritas).toBe('P4')
      expect(auditRows[0]?.newPrioritas).toBe('P1')
      expect(auditRows[0]?.correctedById).toBe(staff.id)

      const statusRes = await updateTicketStatus(db, {
        ticketId: ticket.id,
        status: 'resolved',
        assignedToId: staff.id,
        catatanPenyelesaian: 'Switch inti diganti dan koneksi akuntansi pulih.',
        actorUserId: staff.id,
      })
      expect(statusRes.statusChanged).toBe(true)
      expect(statusRes.ticket.status).toBe('resolved')
      expect(statusRes.ticket.resolvedAt).toBeInstanceOf(Date)

      const fakeTg = createFakeTelegramGateway()
      const notif = await notifyReporterStatusChange(
        {
          chatId: statusRes.telegramChatId,
          ticketCode: statusRes.ticket.ticketCode,
          ringkasanMasalah: statusRes.ticket.ringkasanMasalah,
          oldStatus: statusRes.oldStatus,
          newStatus: statusRes.newStatus,
          catatanPenyelesaian: statusRes.ticket.catatanPenyelesaian,
        },
        { gateway: fakeTg.gateway },
      )
      expect(notif.sent).toBe(true)

      const detailAfter = await getTicketDetail(db, ticket.id)
      expect(detailAfter?.ticket.prioritas).toBe('P1')
      expect(detailAfter?.ticket.isCorrected).toBe(true)
      expect(detailAfter?.ticket.status).toBe('resolved')
      expect(detailAfter?.ticket.catatanPenyelesaian).toBe(
        'Switch inti diganti dan koneksi akuntansi pulih.',
      )
      expect(detailAfter?.ticketCorrections).toHaveLength(1)
    })
  })

  describe('BB-10: Laporan Layanan (Kabag/Manager IT) — filter periode, 5 kategori, 4 prioritas, durasi & CSV berpasangan', () => {
    it('menyaring tiket sesuai rentang tanggal, mengagregasi 5 kategori & 4 prioritas, menghitung durasi penanganan, dan mengekspor CSV UTF-8 BOM berpasangan', async () => {
      // Gunakan periode Agustus 2023 yang terpisah penuh dari demo maupun report-service.test.ts (Mei 2024)
      const range = parseReportDateRange({
        startDate: '2023-08-01',
        endDate: '2023-08-31',
      })

      const managerEmail = `bb10-mgr-${runId}@ptxyz.test`
      const manager = await createWebUser(db, {
        name: `Manager BB10 ${runId}`,
        email: managerEmail,
        password: testPassword,
        role: 'manager_it',
      })
      createdUserIds.push(manager.id)

      const { reporter } = await seedActiveReporter({
        fullName: `Komang Adi ${runId}`,
        locationUnit: 'Site Proyek Denpasar Selatan',
      })

      const t1 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'resolved',
        kategori: 'software',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        prioritas: 'P1',
        ringkasanMasalah: 'Lisensi AutoCAD proyek kadaluwarsa saat revisi akhir',
        jumlahKlarifikasi: 1,
        createdAt: new Date('2023-08-02T08:00:00.000Z'),
        resolvedAt: new Date('2023-08-02T08:45:00.000Z'), // 45 menit
        snapshots: [
          {
            stage: 'first_message',
            roundNumber: 0,
            kategori: 'software',
            dampak: 'Sedang',
            urgensi: 'Sedang',
            prioritas: 'P3',
            createdAt: new Date('2023-08-02T08:00:00.000Z'),
          },
          {
            stage: 'post_clarification',
            roundNumber: 1,
            kategori: 'software',
            dampak: 'Tinggi',
            urgensi: 'Tinggi',
            prioritas: 'P1',
            createdAt: new Date('2023-08-02T08:03:00.000Z'),
          },
        ],
      })

      const t2 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'resolved',
        kategori: 'hardware',
        dampak: 'Tinggi',
        urgensi: 'Sedang',
        prioritas: 'P2',
        ringkasanMasalah: 'SSD workstation proyek rusak',
        createdAt: new Date('2023-08-10T09:00:00.000Z'),
        resolvedAt: new Date('2023-08-10T10:15:00.000Z'), // 75 menit
      })

      const t3 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'in_progress',
        kategori: 'jaringan',
        dampak: 'Sedang',
        urgensi: 'Sedang',
        prioritas: 'P3',
        ringkasanMasalah: 'VPN remote site melambat',
        createdAt: new Date('2023-08-15T10:00:00.000Z'),
      })

      const t4 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'akun',
        dampak: 'Rendah',
        urgensi: 'Rendah',
        prioritas: 'P4',
        ringkasanMasalah: 'Aktivasi akun email staf baru',
        createdAt: new Date('2023-08-20T11:00:00.000Z'),
      })

      const t5 = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'printer',
        dampak: 'Rendah',
        urgensi: 'Sedang',
        prioritas: 'P4',
        ringkasanMasalah: 'Printer ruang administrasi perlu isi tinta',
        createdAt: new Date('2023-08-28T14:00:00.000Z'),
      })

      // Tiket di luar rentang periode wajib tidak ikut terhitung
      const tBefore = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'resolved',
        kategori: 'software',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        prioritas: 'P1',
        ringkasanMasalah: 'Tiket di luar periode (sebelum Agustus 2023)',
        createdAt: new Date('2023-07-31T23:59:59.000Z'),
        resolvedAt: new Date('2023-08-01T00:30:00.000Z'),
      })
      const tAfter = await seedScopedTicket({
        reporterId: reporter.id,
        reporterChatId: reporter.telegramChatId,
        status: 'open',
        kategori: 'jaringan',
        dampak: 'Sedang',
        urgensi: 'Tinggi',
        prioritas: 'P2',
        ringkasanMasalah: 'Tiket di luar periode (sesudah Agustus 2023)',
        createdAt: new Date('2023-09-01T00:00:00.000Z'),
      })

      const report = await getServiceReport(db, range)
      expect(report.totalTickets).toBe(5)
      expect(report.resolvedCount).toBe(2)
      expect(report.avgResolutionMinutes).toBe(60)
      expect(report.pairedClarificationCount).toBe(1)
      expect(report.pairedPriorityChangedCount).toBe(1)

      expect(report.byCategory.map((c) => [c.kategori, c.count])).toEqual([
        ['software', 1],
        ['hardware', 1],
        ['jaringan', 1],
        ['akun', 1],
        ['printer', 1],
      ])
      expect(report.byPriority.map((p) => [p.prioritas, p.count])).toEqual([
        ['P1', 1],
        ['P2', 1],
        ['P3', 1],
        ['P4', 2],
      ])

      const reportedCodes = report.recentTickets.map((r) => r.ticketCode)
      expect(reportedCodes).toEqual([
        t5.ticketCode,
        t4.ticketCode,
        t3.ticketCode,
        t2.ticketCode,
        t1.ticketCode,
      ])
      expect(reportedCodes).not.toContain(tBefore.ticketCode)
      expect(reportedCodes).not.toContain(tAfter.ticketCode)

      // Verifikasi CSV UTF-8 BOM langsung dan melalui rute HTTP GET /api/reports/export
      const csvDirect = await buildTicketsCsv(db, range)
      expect(csvDirect.startsWith('\uFEFF')).toBe(true)

      const managerSignIn = await auth.api.signInEmail({
        body: { email: managerEmail, password: testPassword },
        asResponse: true,
      })
      expect(managerSignIn.status).toBe(200)
      const managerCookie = extractCookieHeader(managerSignIn)

      const exportGetHandler = getRouteHandler(exportRoute, 'GET')
      const exportResponse = await exportGetHandler({
        request: new Request(
          'http://127.0.0.1:3000/api/reports/export?startDate=2023-08-01&endDate=2023-08-31',
          {
            method: 'GET',
            headers: { cookie: managerCookie },
          },
        ),
      })
      expect(exportResponse.status).toBe(200)
      expect(exportResponse.headers.get('content-type')).toContain(
        'text/csv; charset=utf-8',
      )

      // Response.text() sesuai standar Fetch menghapus BOM; baca raw bytes untuk memverifikasi BOM UTF-8 (EF BB BF) di wire HTTP
      const csvBytes = new Uint8Array(await exportResponse.arrayBuffer())
      expect(Array.from(csvBytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
      const csvFromHttp = new TextDecoder('utf-8', { ignoreBOM: true }).decode(
        csvBytes,
      )
      expect(csvFromHttp.startsWith('\uFEFF')).toBe(true)

      const parsedCsv = parseCsvRows(csvFromHttp)
      expect(parsedCsv).toHaveLength(6)
      expect(parsedCsv[0]).toEqual([...TICKETS_CSV_HEADERS])

      const colIndex = new Map<string, number>()
      TICKETS_CSV_HEADERS.forEach((name, idx) => colIndex.set(name, idx))
      const cell = (
        row: string[],
        colName: (typeof TICKETS_CSV_HEADERS)[number],
      ) => row[colIndex.get(colName) ?? -1]

      const pairedRow = parsedCsv
        .slice(1)
        .find((row) => cell(row, 'ticket_code') === t1.ticketCode)
      expect(pairedRow).toBeDefined()
      if (!pairedRow) return

      expect(cell(pairedRow, 'resolution_minutes')).toBe('45')
      expect(cell(pairedRow, 'first_kategori')).toBe('software')
      expect(cell(pairedRow, 'first_dampak')).toBe('Sedang')
      expect(cell(pairedRow, 'first_urgensi')).toBe('Sedang')
      expect(cell(pairedRow, 'first_prioritas')).toBe('P3')
      expect(cell(pairedRow, 'post_kategori')).toBe('software')
      expect(cell(pairedRow, 'post_dampak')).toBe('Tinggi')
      expect(cell(pairedRow, 'post_urgensi')).toBe('Tinggi')
      expect(cell(pairedRow, 'post_prioritas')).toBe('P1')
    })
  })

  describe('BB-11: Manajemen Pengguna (Kabag/Manager IT) — buat akun, ubah peran, nonaktifkan & tolak login', () => {
    it('membuat akun baru, mengubah peran, lalu mencabut seluruh sesi aktif dan menolak login saat dinonaktifkan', async () => {
      const managerEmail = `bb11-mgr-${runId}@ptxyz.test`
      const targetEmail = `bb11-usr-${runId}@ptxyz.test`

      const manager = await createWebUser(db, {
        name: `Manager BB11 ${runId}`,
        email: managerEmail,
        password: testPassword,
        role: 'manager_it',
      })
      createdUserIds.push(manager.id)

      const created = await createWebUser(db, {
        name: `Pengguna Uji BB11 ${runId}`,
        email: targetEmail,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(created.id)
      expect(created.role).toBe('it_support')
      expect(created.isActive).toBe(true)

      const promoted = await updateWebUser(db, {
        userId: created.id,
        actorUserId: manager.id,
        role: 'manager_it',
      })
      expect(promoted.role).toBe('manager_it')

      const demoted = await updateWebUser(db, {
        userId: created.id,
        actorUserId: manager.id,
        role: 'it_support',
      })
      expect(demoted.role).toBe('it_support')

      // Masuk melalui Better Auth untuk membentuk sesi aktif di PostgreSQL
      const signInRes = await auth.api.signInEmail({
        body: { email: targetEmail, password: testPassword },
        asResponse: true,
      })
      expect(signInRes.status).toBe(200)
      const userCookie = extractCookieHeader(signInRes)
      const userHeaders = new Headers({ cookie: userCookie })
      expect((await getSessionUser(userHeaders))?.id).toBe(created.id)

      // Nonaktifkan akun -> sesi aktif terhapus atomik & login baru ditolak
      const deactivated = await setWebUserActive(db, {
        userId: created.id,
        actorUserId: manager.id,
        isActive: false,
      })
      expect(deactivated.user.isActive).toBe(false)
      expect(deactivated.revokedSessionCount).toBeGreaterThanOrEqual(1)

      const remainingSessions = await db
        .select({ id: session.id })
        .from(session)
        .where(eq(session.userId, created.id))
      expect(remainingSessions).toHaveLength(0)

      expect(await getSessionUser(userHeaders)).toBeNull()
      await expect(requireAuthenticatedUser(userHeaders)).rejects.toMatchObject(
        {
          name: 'HttpAuthError',
          status: 401,
        },
      )

      const blockedSignIn = await auth.api.signInEmail({
        body: { email: targetEmail, password: testPassword },
        asResponse: true,
      })
      expect(blockedSignIn.ok).toBe(false)
      expect(blockedSignIn.status).toBe(403)
    })
  })

  describe('BB-12: Otorisasi Peran (403) dan Galat Gemini API (Fallback Manual P3 & [TRIASE MANUAL])', () => {
    it('memblokir it_support dengan HTTP 403 pada guard manajer serta menangani galat/timeout Gemini ke fallback manual P3 dan notifikasi [TRIASE MANUAL]', async () => {
      // Bagian A: Otorisasi peran it_support ditolak dengan HTTP 403 pada guard Manager IT & endpoint ekspor
      const supportEmail = `bb12-sup-${runId}@ptxyz.test`
      const supportUser = await createWebUser(db, {
        name: `Support BB12 ${runId}`,
        email: supportEmail,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(supportUser.id)

      const supportSignIn = await auth.api.signInEmail({
        body: { email: supportEmail, password: testPassword },
        asResponse: true,
      })
      expect(supportSignIn.status).toBe(200)
      const supportHeaders = new Headers({
        cookie: extractCookieHeader(supportSignIn),
      })

      let guardError: unknown = null
      try {
        await requireManagerUser(supportHeaders)
      } catch (error) {
        guardError = error
      }
      expect(guardError).toBeInstanceOf(HttpAuthError)
      expect((guardError as InstanceType<typeof HttpAuthError>).status).toBe(
        403,
      )

      const exportGetHandler = getRouteHandler(exportRoute, 'GET')
      const warnSpy = vi
        .spyOn(logger, 'warn')
        .mockImplementation(() => undefined)
      const errorSpy = vi
        .spyOn(logger, 'error')
        .mockImplementation(() => undefined)

      try {
        const forbiddenExportRes = await exportGetHandler({
          request: new Request('http://127.0.0.1:3000/api/reports/export', {
            method: 'GET',
            headers: supportHeaders,
          }),
        })
        expect(forbiddenExportRes.status).toBe(403)

        // Bagian B1: Simulasi timeout Gemini API menghasilkan kind: 'fallback' (TIMEOUT)
        const timeoutRunner = createTriageRunner({
          timeoutMs: 20,
          maxRetries: 1,
          baseRetryDelayMs: 5,
          caller: () => new Promise<string | undefined>(() => undefined),
          sleep: instantSleep,
        })
        const timeoutResult = await timeoutRunner({
          conversationMessages: [
            {
              role: 'user',
              text: 'Min aplikasi proyek tidak bisa dibuka',
              timestamp: new Date().toISOString(),
            },
          ],
          clarificationCount: 0,
          reporterLocation: 'Site Proyek Barat',
        })
        expect(timeoutResult.kind).toBe('fallback')
        if (timeoutResult.kind === 'fallback') {
          expect(timeoutResult.errorCode).toBe('TIMEOUT')
        }

        // Bagian B2: Simulasi galat Gemini API pada alur webhook -> system_error_logs -> konfirmasi manual P3 -> [TRIASE MANUAL]
        const { reporter, telegramUserId } = await seedActiveReporter({
          fullName: `Nengah Putra ${runId}`,
          locationUnit: 'Site Proyek Gudang Barat',
        })

        const fakeTg = createFakeTelegramGateway()
        const failingRunner = createTriageRunner({
          model: 'gemini-2.5-flash',
          maxRetries: 1,
          baseRetryDelayMs: 5,
          caller: async () => {
            throw new Error('503 Service Unavailable (simulated Gemini outage)')
          },
          sleep: instantSleep,
        })

        const handler = createTelegramWebhookHandler({
          db,
          telegram: fakeTg.gateway,
          triageRunner: failingRunner,
          itGroupId: '-100777999',
        })

        await handler.handleUpdate(
          makeTextUpdate({
            userId: telegramUserId,
            text: 'Min internet gudang barat putus total saat sistem Gemini sedang gangguan',
          }),
        )

        const [fallbackSession] = await db
          .select()
          .from(triageSessions)
          .where(eq(triageSessions.reporterId, reporter.id))
        expect(fallbackSession).toBeDefined()
        expect(fallbackSession?.triageMode).toBe('manual_fallback')
        expect(fallbackSession?.status).toBe('manual_fallback_confirmation')
        expect(fallbackSession?.draftPrioritas).toBe('P3')

        const errorLogsBeforeConfirm = await db
          .select()
          .from(systemErrorLogs)
          .where(eq(systemErrorLogs.sessionId, fallbackSession.id))
        expect(errorLogsBeforeConfirm).toHaveLength(1)
        expect(errorLogsBeforeConfirm[0]?.source).toBe('gemini_triage')
        expect(errorLogsBeforeConfirm[0]?.errorCode).toBe('API_ERROR')

        const fallbackCardMsg = fakeTg.sentMessages[0]
        const confirmManualData = getAllCallbackData(
          fallbackCardMsg?.options?.replyMarkup,
        ).find((data) => data.startsWith('triage:confirm_manual:'))
        expect(confirmManualData).toBeDefined()

        await handler.handleUpdate(
          makeCallbackUpdate({
            userId: telegramUserId,
            data: confirmManualData!,
            messageId: fallbackCardMsg.messageId,
          }),
        )

        const [manualTicket] = await db
          .select()
          .from(tickets)
          .where(eq(tickets.sessionId, fallbackSession.id))
        expect(manualTicket).toBeDefined()
        expect(manualTicket?.ticketCode).toMatch(/^TKT-\d{4}-\d{4,}$/)
        expect(manualTicket?.triageMode).toBe('manual_fallback')
        expect(manualTicket?.prioritas).toBe('P3')
        expect(manualTicket?.kategori).toBeNull()
        expect(manualTicket?.dampak).toBeNull()
        expect(manualTicket?.urgensi).toBeNull()

        const [linkedErrorLog] = await db
          .select()
          .from(systemErrorLogs)
          .where(eq(systemErrorLogs.sessionId, fallbackSession.id))
        expect(linkedErrorLog?.ticketId).toBe(manualTicket.id)

        expect(fakeTg.groupNotifications).toHaveLength(1)
        expect(fakeTg.groupNotifications[0]?.text).toContain('[TRIASE MANUAL]')
        expect(fakeTg.groupNotifications[0]?.text).toContain(
          manualTicket.ticketCode,
        )
        expect(fakeTg.groupNotifications[0]?.text).toContain('P3 — Sedang')
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }
    })
  })
})
