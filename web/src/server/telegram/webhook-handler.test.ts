import crypto from 'node:crypto'
import { config } from 'dotenv'
import { asc, eq, inArray } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Muat .env.local/.env sebelum membaca DATABASE_URL untuk uji integrasi PostgreSQL lokal
config({ path: ['.env.local', '.env'] })

import type { Database } from '#/db'
import * as schema from '#/db/schema'
import {
  invitations,
  systemErrorLogs,
  telegramReporters,
  tickets,
  triageSessions,
  triageSnapshots,
} from '#/db/schema'
import { evaluateServerTriagePolicy } from '#/domain/triage'
import type { TriageRunInput, TriageRunResult, TriageRunner } from '#/server/triage/types'
import {
  createTelegramGateway,
  notifyReporterStatusChange,
  telegramUpdateSchema,
  type TelegramGateway,
  type TelegramInlineKeyboardMarkup,
  type TelegramSendMessageOptions,
  type TelegramSentMessage,
  type TelegramUpdate,
  type TicketStatusUpdatePayload,
} from './telegram-api'
import { parseTriageCallbackData } from './telegram-messages'
import {
  createTelegramWebhookHandler,
  verifyWebhookSecret,
} from './webhook-handler'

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

function createFakeTelegramGateway() {
  let nextMessageId = 1000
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
    async editMessageReplyMarkup(chatId, messageId, replyMarkup): Promise<void> {
      markupEdits.push({ chatId, messageId, replyMarkup })
    },
    async sendItGroupNotification(text, groupId): Promise<TelegramSentMessage | null> {
      const messageId = ++nextMessageId
      groupNotifications.push({ text, groupId, messageId })
      return { messageId, chatId: groupId ?? '-100999' }
    },
    async sendTicketStatusUpdate(chatId, payload): Promise<TelegramSentMessage> {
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

let updateCounter = 1
let messageCounter = 1

function makeTextUpdate(params: {
  userId: number
  text: string
  username?: string
  firstName?: string
  chatType?: string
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
        type: params.chatType ?? 'private',
      },
      text: params.text,
    },
  }
}

function makeCallbackUpdate(params: {
  userId: number
  data: string
  messageId?: number
  callbackId?: string
}): TelegramUpdate {
  return {
    update_id: updateCounter++,
    callback_query: {
      id: params.callbackId ?? `cb-${updateCounter}`,
      from: {
        id: params.userId,
        first_name: 'Karyawan',
      },
      message: {
        message_id: params.messageId ?? 1001,
        chat: {
          id: params.userId,
          type: 'private',
        },
      },
      data: params.data,
    },
  }
}

function getAllCallbackData(
  markup: TelegramInlineKeyboardMarkup | undefined,
): string[] {
  if (!markup) return []
  return markup.inline_keyboard.flat().map((btn) => btn.callback_data)
}

describe('Telegram Webhook Integration & State Machine (PostgreSQL lokal)', () => {
  const runSuffix = crypto.randomBytes(3).toString('hex')
  const baseTelegramUserId =
    910_000_000 + crypto.randomInt(1, 5_000_000) * 10
  let nextUserOffset = 0

  function allocateTelegramUserId(): number {
    return baseTelegramUserId + nextUserOffset++
  }

  let pool: Pool
  let db: Database

  const createdInvitationIds: string[] = []
  const createdTelegramUserIds: string[] = []

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL tidak ditemukan di lingkungan uji (pastikan web/.env terkonfigurasi).',
      )
    }
    pool = new Pool({ connectionString })
    db = drizzle(pool, { schema }) as unknown as Database
    // Verifikasi koneksi PostgreSQL lokal sebelum menjalankan skenario
    await pool.query('SELECT 1')
  })

  afterAll(async () => {
    if (!db || !pool) return

    // Bersihkan hanya baris data milik uji ini sesuai urutan relasi foreign key
    if (createdTelegramUserIds.length > 0) {
      const testReporters = await db
        .select({ id: telegramReporters.id })
        .from(telegramReporters)
        .where(inArray(telegramReporters.telegramUserId, createdTelegramUserIds))
      const reporterIds = testReporters.map((row) => row.id)

      if (reporterIds.length > 0) {
        const testSessions = await db
          .select({ id: triageSessions.id })
          .from(triageSessions)
          .where(inArray(triageSessions.reporterId, reporterIds))
        const sessionIds = testSessions.map((row) => row.id)

        const testTickets = await db
          .select({ id: tickets.id })
          .from(tickets)
          .where(inArray(tickets.reporterId, reporterIds))
        const ticketIds = testTickets.map((row) => row.id)

        if (sessionIds.length > 0) {
          await db
            .delete(systemErrorLogs)
            .where(inArray(systemErrorLogs.sessionId, sessionIds))
          await db
            .delete(triageSnapshots)
            .where(inArray(triageSnapshots.sessionId, sessionIds))
        }
        if (ticketIds.length > 0) {
          await db
            .delete(systemErrorLogs)
            .where(inArray(systemErrorLogs.ticketId, ticketIds))
          await db
            .delete(tickets)
            .where(inArray(tickets.id, ticketIds))
        }
        if (sessionIds.length > 0) {
          await db
            .delete(triageSessions)
            .where(inArray(triageSessions.id, sessionIds))
        }
        await db
          .delete(telegramReporters)
          .where(inArray(telegramReporters.id, reporterIds))
      }
    }

    if (createdInvitationIds.length > 0) {
      await db
        .delete(invitations)
        .where(inArray(invitations.id, createdInvitationIds))
    }

    await pool.end()
  })

  async function seedInvitation(values: {
    code: string
    mode: 'single_user' | 'location_shared'
    prefilledName?: string | null
    locationUnit: string
    maxUses: number | null
    isActive?: boolean
    expiresAt?: Date | null
  }) {
    const [row] = await db
      .insert(invitations)
      .values({
        code: values.code,
        mode: values.mode,
        prefilledName: values.prefilledName ?? null,
        locationUnit: values.locationUnit,
        maxUses: values.maxUses,
        isActive: values.isActive ?? true,
        expiresAt: values.expiresAt ?? null,
      })
      .returning()
    createdInvitationIds.push(row.id)
    return row
  }

  async function seedActiveReporter(params: {
    fullName: string
    locationUnit: string
    isActive?: boolean
  }) {
    const telegramUserId = allocateTelegramUserId()
    const telegramUserIdStr = String(telegramUserId)
    createdTelegramUserIds.push(telegramUserIdStr)

    const [row] = await db
      .insert(telegramReporters)
      .values({
        telegramUserId: telegramUserIdStr,
        telegramChatId: telegramUserIdStr,
        fullName: params.fullName,
        locationUnit: params.locationUnit,
        onboardingState: 'active',
        isActive: params.isActive ?? true,
      })
      .returning()

    return { reporter: row, telegramUserId }
  }

  describe('BB-01 & BB-02: Verifikasi secret token webhook & validasi batas masuk', () => {
    it('menerima token webhook yang tepat dan menolak token kosong, salah, atau beda panjang', () => {
      const secret = 'rahasia-webhook-ptxyz-2027'
      expect(verifyWebhookSecret(secret, secret)).toBe(true)
      expect(verifyWebhookSecret(null, secret)).toBe(false)
      expect(verifyWebhookSecret('', secret)).toBe(false)
      expect(verifyWebhookSecret(secret, '')).toBe(false)
      expect(verifyWebhookSecret('rahasia-webhook-ptxyz-9999', secret)).toBe(
        false,
      )
      expect(verifyWebhookSecret('pendek', secret)).toBe(false)
    })

    it('memvalidasi payload Telegram Update dan callback_data pada batas masuk', () => {
      expect(
        telegramUpdateSchema.safeParse({
          update_id: 123,
          message: {
            message_id: 1,
            from: { id: 100, first_name: 'Budi' },
            chat: { id: 100, type: 'private' },
            text: 'Halo',
          },
        }).success,
      ).toBe(true)

      expect(telegramUpdateSchema.safeParse({ invalid: true }).success).toBe(
        false,
      )

      const sampleUuid = crypto.randomUUID()
      expect(parseTriageCallbackData(`triage:confirm:${sampleUuid}`)).toEqual({
        action: 'confirm',
        sessionId: sampleUuid,
      })
      expect(parseTriageCallbackData('triage:unknown:123')).toBeNull()
      expect(parseTriageCallbackData('triage:confirm:not-a-uuid')).toBeNull()
    })
  })

  describe('Aktivasi Undangan Telegram (single_user & location_shared)', () => {
    it('mengaktifkan single_user dengan prefilledName langsung aktif dan menutup kuota maxUses=1', async () => {
      const code = `SU-${runSuffix}-1`
      const invite = await seedInvitation({
        code,
        mode: 'single_user',
        prefilledName: 'Raka Mahendra',
        locationUnit: 'Head Office — Divisi Teknik',
        maxUses: 1,
      })

      const fakeTg = createFakeTelegramGateway()
      const unusedTriage: TriageRunner = async () => {
        throw new Error('Tidak semestinya memanggil triage saat aktivasi')
      }
      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: unusedTriage,
        itGroupId: '-10012345',
      })

      const userId1 = allocateTelegramUserId()
      createdTelegramUserIds.push(String(userId1))

      await handler.handleUpdate(
        makeTextUpdate({
          userId: userId1,
          text: `/start ${code}`,
          username: 'raka_ho',
        }),
      )

      const [createdReporter] = await db
        .select()
        .from(telegramReporters)
        .where(eq(telegramReporters.telegramUserId, String(userId1)))
      expect(createdReporter).toBeDefined()
      expect(createdReporter.fullName).toBe('Raka Mahendra')
      expect(createdReporter.locationUnit).toBe('Head Office — Divisi Teknik')
      expect(createdReporter.onboardingState).toBe('active')
      expect(createdReporter.invitationId).toBe(invite.id)

      const [updatedInvite] = await db
        .select()
        .from(invitations)
        .where(eq(invitations.id, invite.id))
      expect(updatedInvite.usedCount).toBe(1)
      expect(updatedInvite.isActive).toBe(false)
      expect(fakeTg.sentMessages[0]?.text).toContain('Raka Mahendra')
      expect(fakeTg.sentMessages[0]?.text).toContain('telah aktif')

      // Karyawan kedua mencoba kode single_user yang sudah habis harus ditolak
      const userId2 = allocateTelegramUserId()
      createdTelegramUserIds.push(String(userId2))
      await handler.handleUpdate(
        makeTextUpdate({
          userId: userId2,
          text: `/start ${code}`,
        }),
      )
      const [secondReporter] = await db
        .select()
        .from(telegramReporters)
        .where(eq(telegramReporters.telegramUserId, String(userId2)))
      expect(secondReporter).toBeUndefined()
      expect(fakeTg.sentMessages[1]?.text).toContain('tidak aktif')
    })

    it('mengaktifkan location_shared -> meminta nama lengkap sekali -> menjadi active', async () => {
      const code = `LS-${runSuffix}-1`
      const invite = await seedInvitation({
        code,
        mode: 'location_shared',
        locationUnit: 'Site Proyek Konstruksi B',
        maxUses: null,
      })

      const fakeTg = createFakeTelegramGateway()
      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: async () => {
          throw new Error('Tidak semestinya memanggil triage saat onboarding')
        },
        itGroupId: '-10012345',
      })

      const userId = allocateTelegramUserId()
      createdTelegramUserIds.push(String(userId))

      await handler.handleUpdate(
        makeTextUpdate({
          userId,
          text: `/start ${code}`,
          firstName: 'Siti',
        }),
      )

      const [awaitingReporter] = await db
        .select()
        .from(telegramReporters)
        .where(eq(telegramReporters.telegramUserId, String(userId)))
      expect(awaitingReporter.onboardingState).toBe('awaiting_name')
      expect(awaitingReporter.locationUnit).toBe('Site Proyek Konstruksi B')
      expect(fakeTg.sentMessages[0]?.text).toContain('Nama Lengkap')

      const [inviteAfterUse] = await db
        .select()
        .from(invitations)
        .where(eq(invitations.id, invite.id))
      expect(inviteAfterUse.usedCount).toBe(1)
      expect(inviteAfterUse.isActive).toBe(true)

      // Pesan berikutnya melengkapi nama dan mengubah status onboarding menjadi active
      await handler.handleUpdate(
        makeTextUpdate({
          userId,
          text: '  Siti Rahmawati  ',
        }),
      )

      const [activeReporter] = await db
        .select()
        .from(telegramReporters)
        .where(eq(telegramReporters.telegramUserId, String(userId)))
      expect(activeReporter.onboardingState).toBe('active')
      expect(activeReporter.fullName).toBe('Siti Rahmawati')
      expect(fakeTg.sentMessages[1]?.text).toContain('Siti Rahmawati')
      expect(fakeTg.sentMessages[1]?.text).toContain('selesai')
    })

    it('menolak pelapor belum terdaftar, kode kedaluwarsa, serta pelapor nonaktif', async () => {
      const expiredCode = `EXP-${runSuffix}`
      await seedInvitation({
        code: expiredCode,
        mode: 'location_shared',
        locationUnit: 'Head Office',
        maxUses: null,
        expiresAt: new Date(Date.now() - 60_000),
      })

      const fakeTg = createFakeTelegramGateway()
      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: async () => {
          throw new Error('Tidak semestinya memanggil triage')
        },
      })

      const unregisteredUserId = allocateTelegramUserId()
      await handler.handleUpdate(
        makeTextUpdate({
          userId: unregisteredUserId,
          text: 'Min wifi mati nih',
        }),
      )
      expect(fakeTg.sentMessages[0]?.text).toContain('belum terdaftar')

      await handler.handleUpdate(
        makeTextUpdate({
          userId: unregisteredUserId,
          text: `/start ${expiredCode}`,
        }),
      )
      expect(fakeTg.sentMessages[1]?.text).toContain('kedaluwarsa')

      const { telegramUserId: inactiveUserId } = await seedActiveReporter({
        fullName: 'Karyawan Nonaktif',
        locationUnit: 'Head Office',
        isActive: false,
      })
      await handler.handleUpdate(
        makeTextUpdate({
          userId: inactiveUserId,
          text: 'Halo IT butuh bantuan',
        }),
      )
      expect(fakeTg.sentMessages[2]?.text).toContain('dinonaktifkan')
    })
  })

  describe('BB-03 & BB-06: Laporan lengkap -> snapshot -> konfirmasi atomik -> notifikasi grup IT', () => {
    it('membuat tiket TKT-YYYY-xxxx secara atomik, menautkan snapshot, mengirim [TIKET BARU], dan idempoten saat klik ganda', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: 'Budi Santoso',
        locationUnit: 'Site Proyek Konstruksi A',
      })

      const fakeTg = createFakeTelegramGateway()
      const mockTriage: TriageRunner = async (input: TriageRunInput): Promise<TriageRunResult> => {
        const raw = {
          kategori: 'jaringan',
          dampak: 'Tinggi',
          urgensi: 'Tinggi',
          butuh_klarifikasi: false,
          pertanyaan_klarifikasi: null,
          ringkasan_masalah: 'Internet utama Site Proyek A mati total mengganggu seluruh tim.',
          alasan_singkat: 'Seluruh tim site tidak dapat mengirim laporan harian hari ini.',
        }
        return {
          kind: 'ok',
          decision: evaluateServerTriagePolicy(raw, input.clarificationCount),
          modelName: 'gemini-2.5-flash',
          rawResponseJson: raw,
          latencyMs: 320,
        }
      }

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: mockTriage,
        itGroupId: '-100777888',
      })

      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Min internet site A mati total dari pagi, semua staf gak bisa kirim laporan hari ini',
        }),
      )

      // Verifikasi kartu draf + 3 tombol inline
      expect(fakeTg.sentMessages).toHaveLength(1)
      const draftMsg = fakeTg.sentMessages[0]
      expect(draftMsg.text).toContain('Internet utama Site Proyek A mati total')
      expect(draftMsg.text).toContain('Jaringan')
      expect(draftMsg.text).toContain('P1 — Kritis')

      const callbackDatas = getAllCallbackData(draftMsg.options?.replyMarkup)
      expect(callbackDatas).toHaveLength(3)
      const confirmData = callbackDatas.find((c) => c.startsWith('triage:confirm:'))
      const addNoteData = callbackDatas.find((c) => c.startsWith('triage:add_note:'))
      const cancelData = callbackDatas.find((c) => c.startsWith('triage:cancel:'))
      expect(confirmData).toBeDefined()
      expect(addNoteData).toBeDefined()
      expect(cancelData).toBeDefined()

      const parsedConfirm = parseTriageCallbackData(confirmData)
      expect(parsedConfirm).not.toBeNull()
      const sessionId = parsedConfirm!.sessionId

      const snapshotsBeforeConfirm = await db
        .select()
        .from(triageSnapshots)
        .where(eq(triageSnapshots.sessionId, sessionId))
      expect(snapshotsBeforeConfirm).toHaveLength(1)
      expect(snapshotsBeforeConfirm[0].stage).toBe('first_message')
      expect(snapshotsBeforeConfirm[0].roundNumber).toBe(0)
      expect(snapshotsBeforeConfirm[0].ticketId).toBeNull()

      // Konfirmasi tombol inline
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: confirmData!,
          messageId: draftMsg.messageId,
        }),
      )

      const [createdTicket] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.sessionId, sessionId))
      expect(createdTicket).toBeDefined()
      expect(createdTicket.ticketCode).toMatch(/^TKT-\d{4}-\d{4,}$/)
      expect(createdTicket.reporterId).toBe(reporter.id)
      expect(createdTicket.triageMode).toBe('llm_auto')
      expect(createdTicket.kategori).toBe('jaringan')
      expect(createdTicket.dampak).toBe('Tinggi')
      expect(createdTicket.urgensi).toBe('Tinggi')
      expect(createdTicket.prioritas).toBe('P1')
      expect(createdTicket.jumlahKlarifikasi).toBe(0)
      expect(createdTicket.pesanAwal).toContain('internet site A mati total')
      expect(createdTicket.transkripLengkap).toContain('Pelapor: Min internet site A mati total')
      expect(createdTicket.telegramGroupMessageId).toBe(
        String(fakeTg.groupNotifications[0]?.messageId),
      )

      const snapshotsAfterConfirm = await db
        .select()
        .from(triageSnapshots)
        .where(eq(triageSnapshots.sessionId, sessionId))
      expect(snapshotsAfterConfirm[0].ticketId).toBe(createdTicket.id)

      const [completedSession] = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.id, sessionId))
      expect(completedSession.status).toBe('completed')

      // Verifikasi pesan ke pelapor dan notifikasi grup IT
      expect(fakeTg.sentMessages[1]?.text).toContain(createdTicket.ticketCode)
      expect(fakeTg.groupNotifications).toHaveLength(1)
      expect(fakeTg.groupNotifications[0].text).toContain('[TIKET BARU]')
      expect(fakeTg.groupNotifications[0].text).toContain(createdTicket.ticketCode)
      expect(fakeTg.groupNotifications[0].text).toContain('Budi Santoso')
      expect(fakeTg.groupNotifications[0].text).toContain('Site Proyek Konstruksi A')
      expect(fakeTg.markupEdits).toHaveLength(1)

      // Uji idempotensi: klik konfirmasi kedua tidak boleh membuat tiket duplikat
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: confirmData!,
          messageId: draftMsg.messageId,
        }),
      )
      const ticketsForReporter = await db
        .select()
        .from(tickets)
        .where(eq(tickets.reporterId, reporter.id))
      expect(ticketsForReporter).toHaveLength(1)
      expect(fakeTg.groupNotifications).toHaveLength(1)
      expect(fakeTg.callbackAnswers.at(-1)?.text).toContain('sudah dikonfirmasi')
    })
  })

  describe('BB-04: Alur klarifikasi maksimal 2 putaran & perekaman snapshot berpasangan', () => {
    it('menghentikan klarifikasi otomatis pada putaran ke-2 serta menautkan snapshot first_message dan post_clarification', async () => {
      const { telegramUserId } = await seedActiveReporter({
        fullName: 'Dewi Anggraini',
        locationUnit: 'Head Office — Keuangan',
      })

      const fakeTg = createFakeTelegramGateway()
      let callCount = 0

      const mockAmbiguousTriage: TriageRunner = async (
        input: TriageRunInput,
      ): Promise<TriageRunResult> => {
        callCount += 1
        if (callCount === 1) {
          const raw = {
            kategori: 'printer',
            dampak: 'Rendah',
            urgensi: 'Rendah',
            butuh_klarifikasi: true,
            pertanyaan_klarifikasi:
              'Apakah printer tersebut digunakan bersama tim atau hanya perangkat pribadi?',
            ringkasan_masalah: 'Printer di divisi keuangan bermasalah.',
            alasan_singkat: 'Informasi cakupan pengguna dan tenggat belum lengkap.',
          }
          return {
            kind: 'ok',
            decision: evaluateServerTriagePolicy(raw, input.clarificationCount),
            modelName: 'gemini-2.5-flash',
            rawResponseJson: raw,
            latencyMs: 250,
          }
        }
        if (callCount === 2) {
          const raw = {
            kategori: 'printer',
            dampak: 'Sedang',
            urgensi: 'Sedang',
            butuh_klarifikasi: true,
            pertanyaan_klarifikasi:
              'Apakah dokumen yang akan dicetak memiliki tenggat hari ini?',
            ringkasan_masalah: 'Printer bersama ruang keuangan gagal mencetak.',
            alasan_singkat: 'Perangkat bersama terdampak; tenggat pekerjaan masih perlu dipastikan.',
          }
          return {
            kind: 'ok',
            decision: evaluateServerTriagePolicy(raw, input.clarificationCount),
            modelName: 'gemini-2.5-flash',
            rawResponseJson: raw,
            latencyMs: 260,
          }
        }
        // Putaran ke-3: LLM tetap meminta klarifikasi, tetapi server wajib menghentikannya di batas 2 putaran
        const raw = {
          kategori: 'printer',
          dampak: 'Sedang',
          urgensi: 'Tinggi',
          butuh_klarifikasi: true,
          pertanyaan_klarifikasi: 'Apakah ada kode galat di layar printer?',
          ringkasan_masalah:
            'Printer bersama ruang keuangan macet menjelang cetak berkas pajak sore ini.',
          alasan_singkat:
            'Memengaruhi satu divisi dengan tenggat pelaporan pajak hari yang sama.',
        }
        return {
          kind: 'ok',
          decision: evaluateServerTriagePolicy(raw, input.clarificationCount),
          modelName: 'gemini-2.5-flash',
          rawResponseJson: raw,
          latencyMs: 270,
        }
      }

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: mockAmbiguousTriage,
        itGroupId: '-100777888',
      })

      // Pesan 1 -> bot kirim pertanyaan klarifikasi 1/2
      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: 'Min printer error nih' }),
      )
      expect(fakeTg.sentMessages[0]?.text).toContain('Pertanyaan Klarifikasi (1/2)')

      // Pesan 2 -> bot kirim pertanyaan klarifikasi 2/2
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Ini printer bersama satu ruangan keuangan',
        }),
      )
      expect(fakeTg.sentMessages[1]?.text).toContain('Pertanyaan Klarifikasi (2/2)')

      // Pesan 3 -> batas 2 putaran tercapai, bot wajib kirim kartu konfirmasi draf (bukan klarifikasi ke-3)
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Iya butuh cetak berkas pajak sore ini jam 4',
        }),
      )
      const draftCardMsg = fakeTg.sentMessages[2]
      expect(draftCardMsg?.text).toContain('Ringkasan Draf Tiket')
      expect(draftCardMsg?.text).toContain('P2 — Tinggi')
      expect(draftCardMsg?.text).toContain('batas maksimal')

      const confirmData = getAllCallbackData(
        draftCardMsg?.options?.replyMarkup,
      ).find((c) => c.startsWith('triage:confirm:'))
      expect(confirmData).toBeDefined()
      const sessionId = parseTriageCallbackData(confirmData)!.sessionId

      // Konfirmasi draf menjadi tiket
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: confirmData!,
          messageId: draftCardMsg.messageId,
        }),
      )

      const [createdTicket] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.sessionId, sessionId))
      expect(createdTicket).toBeDefined()
      expect(createdTicket.jumlahKlarifikasi).toBe(2)
      expect(createdTicket.prioritas).toBe('P2')
      expect(createdTicket.transkripLengkap).toContain('Pelapor: Min printer error nih')
      expect(createdTicket.transkripLengkap).toContain('Bot: Apakah printer tersebut digunakan bersama tim')

      const snapshots = await db
        .select()
        .from(triageSnapshots)
        .where(eq(triageSnapshots.sessionId, sessionId))
        .orderBy(asc(triageSnapshots.roundNumber))

      expect(snapshots).toHaveLength(3)
      expect(snapshots[0].stage).toBe('first_message')
      expect(snapshots[0].roundNumber).toBe(0)
      expect(snapshots[0].prioritas).toBe('P4')
      expect(snapshots[0].ticketId).toBe(createdTicket.id)

      expect(snapshots[1].stage).toBe('post_clarification')
      expect(snapshots[1].roundNumber).toBe(1)
      expect(snapshots[1].ticketId).toBe(createdTicket.id)

      expect(snapshots[2].stage).toBe('post_clarification')
      expect(snapshots[2].roundNumber).toBe(2)
      expect(snapshots[2].butuhKlarifikasi).toBe(false)
      expect(snapshots[2].prioritas).toBe('P2')
      expect(snapshots[2].ticketId).toBe(createdTicket.id)
    })
  })

  describe('Tambah Keterangan, pembatalan sesi (/batal & tombol Batalkan), serta BB-07 (/status)', () => {
    it('mendukung Tambah Keterangan yang memperbarui draf lalu membatalkan sesi lewat tombol Batalkan', async () => {
      const { telegramUserId } = await seedActiveReporter({
        fullName: 'Eko Wijaya',
        locationUnit: 'Head Office — Operasional',
      })

      const fakeTg = createFakeTelegramGateway()
      let calls = 0
      const mockTriage: TriageRunner = async (input): Promise<TriageRunResult> => {
        calls += 1
        const raw =
          calls === 1
            ? {
                kategori: 'software',
                dampak: 'Rendah',
                urgensi: 'Rendah',
                butuh_klarifikasi: false,
                pertanyaan_klarifikasi: null,
                ringkasan_masalah: 'Permintaan instalasi AutoCAD.',
                alasan_singkat: 'Permintaan rutin satu pengguna.',
              }
            : {
                kategori: 'software',
                dampak: 'Sedang',
                urgensi: 'Tinggi',
                butuh_klarifikasi: false,
                pertanyaan_klarifikasi: null,
                ringkasan_masalah:
                  'Permintaan instalasi mendesak AutoCAD untuk tim tender sore ini.',
                alasan_singkat: 'Dibutuhkan beberapa drafter dengan tenggat sore ini.',
              }
        return {
          kind: 'ok',
          decision: evaluateServerTriagePolicy(raw, input.clarificationCount),
          modelName: 'gemini-2.5-flash',
          rawResponseJson: raw,
          latencyMs: 180,
        }
      }

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: mockTriage,
      })

      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: 'Mas tolong install AutoCAD' }),
      )
      const firstDraft = fakeTg.sentMessages[0]
      expect(firstDraft.text).toContain('P4 — Rendah')

      const addNoteData = getAllCallbackData(firstDraft.options?.replyMarkup).find(
        (c) => c.startsWith('triage:add_note:'),
      )!
      const sessionId = parseTriageCallbackData(addNoteData)!.sessionId

      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: addNoteData,
          messageId: firstDraft.messageId,
        }),
      )
      expect(fakeTg.sentMessages[1]?.text).toContain('keterangan tambahan')

      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Tambahan: untuk 3 drafter persiapan tender sore ini',
        }),
      )
      const updatedDraft = fakeTg.sentMessages[2]
      expect(updatedDraft.text).toContain('P2 — Tinggi')

      const cancelData = getAllCallbackData(
        updatedDraft.options?.replyMarkup,
      ).find((c) => c.startsWith('triage:cancel:'))!
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: cancelData,
          messageId: updatedDraft.messageId,
        }),
      )

      const [cancelledSession] = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.id, sessionId))
      expect(cancelledSession.status).toBe('cancelled')
      expect(fakeTg.sentMessages[3]?.text).toContain('telah dibatalkan')
    })

    it('membatalkan sesi aktif lewat perintah /batal dan mengabaikan pesan dari grup non-pribadi', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: 'Hendra Saputra',
        locationUnit: 'Head Office — Umum',
      })

      const fakeTg = createFakeTelegramGateway()
      const clarifyTriage: TriageRunner = async (input): Promise<TriageRunResult> => {
        const raw = {
          kategori: 'hardware',
          dampak: 'Rendah',
          urgensi: 'Sedang',
          butuh_klarifikasi: true,
          pertanyaan_klarifikasi: 'Apakah perangkat masih bisa menyala untuk sementara?',
          ringkasan_masalah: 'Monitor berkedip.',
          alasan_singkat: 'Perlu memastikan ketersediaan workaround.',
        }
        return {
          kind: 'ok',
          decision: evaluateServerTriagePolicy(raw, input.clarificationCount),
          modelName: 'gemini-2.5-flash',
          rawResponseJson: raw,
          latencyMs: 140,
        }
      }

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: clarifyTriage,
      })

      // Pesan dari chat grup harus diabaikan tanpa balasan maupun pemanggilan triage
      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Obrolan internal grup IT',
          chatType: 'supergroup',
        }),
      )
      expect(fakeTg.sentMessages).toHaveLength(0)

      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: 'Monitor saya berkedip' }),
      )
      expect(fakeTg.sentMessages[0]?.text).toContain('Pertanyaan Klarifikasi (1/2)')

      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: '/batal' }),
      )
      expect(fakeTg.sentMessages[1]?.text).toContain('telah dibatalkan')

      const sessions = await db
        .select()
        .from(triageSessions)
        .where(eq(triageSessions.reporterId, reporter.id))
      expect(sessions).toHaveLength(1)
      expect(sessions[0].status).toBe('cancelled')
    })

    it('BB-07: perintah /status menampilkan tiket aktif terbaru (maks 5) dan mengecualikan tiket dibatalkan', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: 'Farhan Hidayat',
        locationUnit: 'Head Office — Pengadaan',
      })

      const codePrefix = `TKT-99${runSuffix.slice(0, 2).toUpperCase()}`
      await db.insert(tickets).values([
        {
          ticketCode: `${codePrefix}-0001`,
          reporterId: reporter.id,
          status: 'open',
          triageMode: 'llm_auto',
          kategori: 'software',
          dampak: 'Rendah',
          urgensi: 'Sedang',
          prioritas: 'P4',
          ringkasanMasalah: 'Instalasi Microsoft Project.',
          pesanAwal: 'Install MS Project',
          transkripLengkap: 'Pelapor: Install MS Project',
        },
        {
          ticketCode: `${codePrefix}-0002`,
          reporterId: reporter.id,
          status: 'in_progress',
          triageMode: 'llm_auto',
          kategori: 'akun',
          dampak: 'Rendah',
          urgensi: 'Tinggi',
          prioritas: 'P3',
          ringkasanMasalah: 'Reset password email kantor.',
          pesanAwal: 'Lupa password email',
          transkripLengkap: 'Pelapor: Lupa password email',
        },
        {
          ticketCode: `${codePrefix}-0003`,
          reporterId: reporter.id,
          status: 'cancelled',
          triageMode: 'llm_auto',
          kategori: 'hardware',
          dampak: 'Rendah',
          urgensi: 'Rendah',
          prioritas: 'P4',
          ringkasanMasalah: 'Mouse cadangan dibatalkan.',
          pesanAwal: 'Batal butuh mouse',
          transkripLengkap: 'Pelapor: Batal butuh mouse',
        },
      ])

      const fakeTg = createFakeTelegramGateway()
      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: async () => {
          throw new Error('Tidak semestinya memanggil triage saat /status')
        },
      })

      await handler.handleUpdate(
        makeTextUpdate({ userId: telegramUserId, text: '/status' }),
      )

      const statusMsg = fakeTg.sentMessages[0]?.text ?? ''
      expect(statusMsg).toContain(`${codePrefix}-0001`)
      expect(statusMsg).toContain('[Terbuka]')
      expect(statusMsg).toContain(`${codePrefix}-0002`)
      expect(statusMsg).toContain('[Diproses]')
      expect(statusMsg).not.toContain(`${codePrefix}-0003`)
    })
  })

  describe('BB-12: Fallback manual saat galat Gemini API & helper notifikasi status aman', () => {
    it('mencatat system_error_logs, mengirim tombol manual, menyimpan tiket P3 manual_fallback, dan mengirim [TRIASE MANUAL]', async () => {
      const { reporter, telegramUserId } = await seedActiveReporter({
        fullName: 'Gita Purnama',
        locationUnit: 'Site Proyek Konstruksi C',
      })

      const fakeTg = createFakeTelegramGateway()
      const failingTriage: TriageRunner = async (): Promise<TriageRunResult> => ({
        kind: 'fallback',
        errorCode: 'TIMEOUT',
        errorMessage: 'Gemini API request timed out after 15000ms',
        modelName: 'gemini-2.5-flash',
        latencyMs: 15002,
      })

      const handler = createTelegramWebhookHandler({
        db,
        telegram: fakeTg.gateway,
        triageRunner: failingTriage,
        itGroupId: '-100555666',
      })

      await handler.handleUpdate(
        makeTextUpdate({
          userId: telegramUserId,
          text: 'Server aplikasi proyek di site C tidak bisa dibuka dari tadi',
        }),
      )

      // Verifikasi pesan fallback manual dan 2 tombol inline
      expect(fakeTg.sentMessages).toHaveLength(1)
      const fallbackMsg = fakeTg.sentMessages[0]
      expect(fallbackMsg.text).toContain('laporan manual')
      expect(fallbackMsg.text).toContain('P3 — Sedang')

      const buttons = fallbackMsg.options?.replyMarkup?.inline_keyboard.flat() ?? []
      expect(buttons).toHaveLength(2)
      expect(buttons[0]?.text).toBe('Kirim sebagai Laporan Manual')
      expect(buttons[0]?.callback_data).toMatch(/^triage:confirm_manual:/)
      expect(buttons[1]?.text).toBe('Batalkan')
      expect(buttons[1]?.callback_data).toMatch(/^triage:cancel:/)

      const sessionId = parseTriageCallbackData(buttons[0]?.callback_data)!.sessionId

      const errorLogsBefore = await db
        .select()
        .from(systemErrorLogs)
        .where(eq(systemErrorLogs.sessionId, sessionId))
      expect(errorLogsBefore).toHaveLength(1)
      expect(errorLogsBefore[0].source).toBe('gemini_triage')
      expect(errorLogsBefore[0].errorCode).toBe('TIMEOUT')
      expect(errorLogsBefore[0].message).toContain('timed out')

      // Konfirmasi laporan manual
      await handler.handleUpdate(
        makeCallbackUpdate({
          userId: telegramUserId,
          data: buttons[0]!.callback_data,
          messageId: fallbackMsg.messageId,
        }),
      )

      const [manualTicket] = await db
        .select()
        .from(tickets)
        .where(eq(tickets.sessionId, sessionId))
      expect(manualTicket).toBeDefined()
      expect(manualTicket.ticketCode).toMatch(/^TKT-\d{4}-\d{4,}$/)
      expect(manualTicket.reporterId).toBe(reporter.id)
      expect(manualTicket.triageMode).toBe('manual_fallback')
      expect(manualTicket.kategori).toBeNull()
      expect(manualTicket.dampak).toBeNull()
      expect(manualTicket.urgensi).toBeNull()
      expect(manualTicket.prioritas).toBe('P3')
      expect(manualTicket.telegramGroupMessageId).toBe(
        String(fakeTg.groupNotifications[0]?.messageId),
      )

      const errorLogsAfter = await db
        .select()
        .from(systemErrorLogs)
        .where(eq(systemErrorLogs.sessionId, sessionId))
      expect(errorLogsAfter[0].ticketId).toBe(manualTicket.id)

      expect(fakeTg.groupNotifications).toHaveLength(1)
      expect(fakeTg.groupNotifications[0].text).toContain('[TRIASE MANUAL]')
      expect(fakeTg.groupNotifications[0].text).toContain(manualTicket.ticketCode)
      expect(fakeTg.groupNotifications[0].text).toContain('Gita Purnama')
    })

    it('notifyReporterStatusChange aman (no-op + log peringatan) saat TELEGRAM_BOT_TOKEN kosong atau API gagal', async () => {
      const stdoutSpy = vi
        .spyOn(process.stdout, 'write')
        .mockImplementation(() => true)

      try {
        const skipped = await notifyReporterStatusChange(
          {
            chatId: '910000001',
            ticketCode: 'TKT-2026-0001',
            ringkasanMasalah: 'Instalasi AutoCAD.',
            oldStatus: 'open',
            newStatus: 'in_progress',
          },
          { env: {} },
        )
        expect(skipped).toEqual({ sent: false, reason: 'bot_token_unset' })

        const failingGateway: TelegramGateway = {
          ...createFakeTelegramGateway().gateway,
          async sendTicketStatusUpdate() {
            throw new Error('Simulasi gangguan jaringan Telegram')
          },
        }
        const failed = await notifyReporterStatusChange(
          {
            chatId: '910000001',
            ticketCode: 'TKT-2026-0001',
            ringkasanMasalah: 'Instalasi AutoCAD.',
            oldStatus: 'in_progress',
            newStatus: 'resolved',
            catatanPenyelesaian: 'AutoCAD selesai terpasang.',
          },
          { gateway: failingGateway },
        )
        expect(failed).toEqual({ sent: false, reason: 'api_error' })
      } finally {
        stdoutSpy.mockRestore()
      }
    })

    it('createTelegramGateway mengirim permintaan HTTP yang tepat ke Telegram Bot API', async () => {
      const calls: Array<{ url: string; body: Record<string, unknown> }> = []
      const stubFetch: typeof fetch = async (input, init) => {
        const url = String(input)
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<
          string,
          unknown
        >
        calls.push({ url, body })

        if (url.endsWith('/editMessageReplyMarkup')) {
          return new Response(
            JSON.stringify({
              ok: false,
              error_code: 400,
              description: 'Bad Request: message is not modified',
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(
          JSON.stringify({
            ok: true,
            result: { message_id: 42, chat: { id: Number(body.chat_id ?? 0) } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }

      const gateway = createTelegramGateway({
        botToken: '12345:TEST_TOKEN',
        apiBaseUrl: 'https://telegram.example.test/',
        itGroupId: '-100444',
        fetchImpl: stubFetch,
      })

      const sent = await gateway.sendTicketStatusUpdate('910000123', {
        ticketCode: 'TKT-2026-0099',
        ringkasanMasalah: 'Printer macet.',
        oldStatus: 'open',
        newStatus: 'resolved',
        catatanPenyelesaian: 'Roller printer dibersihkan.',
      })
      expect(sent).toEqual({ messageId: 42, chatId: '910000123' })
      expect(calls[0]?.url).toBe(
        'https://telegram.example.test/bot12345:TEST_TOKEN/sendMessage',
      )
      expect(String(calls[0]?.body.text)).toContain('TKT-2026-0099')
      expect(String(calls[0]?.body.text)).toContain('Terbuka -> Selesai')

      const groupSent = await gateway.sendItGroupNotification('[TIKET BARU]')
      expect(groupSent?.messageId).toBe(42)
      expect(calls[1]?.body.chat_id).toBe('-100444')

      // "message is not modified" harus ditangani tanpa melempar galat
      await expect(
        gateway.editMessageReplyMarkup('910000123', 42),
      ).resolves.toBeUndefined()
    })
  })
})
