import crypto from 'node:crypto'
import { and, desc, eq, inArray, ne } from 'drizzle-orm'

import type { Database } from '#/db'
import {
  systemErrorLogs,
  telegramReporters,
  tickets,
  triageSessions,
  triageSnapshots,
} from '#/db/schema'
import { nextTicketCode } from '#/db/ticket-sequence'
import type {
  TriageMessageTurn,
  TriageSessionStatus,
  TriageSnapshotStage,
} from '#/domain/ticket'
import {
  MANUAL_FALLBACK_PRIORITY,
  MAX_CLARIFICATION_ROUNDS,
} from '#/domain/triage'
import { logger } from '#/lib/logger'
import type { TriageRunResult, TriageRunner } from '#/server/triage/types'
import {
  activateReporterWithInvitation,
  completeReporterOnboardingName,
  type TelegramReporterRecord,
} from './invitation-service'
import type {
  TelegramCallbackQuery,
  TelegramGateway,
  TelegramMessage,
  TelegramUpdate,
} from './telegram-api'
import {
  formatActivationSuccessMessage,
  formatAddNotePromptMessage,
  formatAskFullNameMessage,
  formatClarificationQuestionMessage,
  formatDraftConfirmationCard,
  formatFullTranscript,
  formatInvalidFullNameMessage,
  formatInvitationErrorMessage,
  formatItGroupManualFallbackNotification,
  formatItGroupNewTicketNotification,
  formatManualFallbackConfirmationCard,
  formatNoActiveSessionToCancelMessage,
  formatOnboardingCompleteMessage,
  formatPendingDraftReminderMessage,
  formatReporterTicketStatusList,
  formatSessionCancelledMessage,
  formatTicketCreatedForReporter,
  formatUnknownCommandMessage,
  formatUnregisteredOrInactiveMessage,
  formatUnsupportedMessageTypeMessage,
  formatWelcomeBackMessage,
  parseTriageCallbackData,
} from './telegram-messages'

const ACTIVE_SESSION_STATUSES: readonly TriageSessionStatus[] = [
  'collecting',
  'awaiting_clarification',
  'awaiting_confirmation',
  'awaiting_additional_note',
  'manual_fallback_confirmation',
]

const STATUS_HISTORY_LIMIT = 5
const MAX_FALLBACK_SUMMARY_LENGTH = 160

type TriageSessionRecord = typeof triageSessions.$inferSelect

export interface TelegramWebhookHandlerDeps {
  db: Database
  telegram: TelegramGateway
  triageRunner: TriageRunner
  itGroupId?: string
  now?: () => Date
}

export interface TelegramWebhookHandler {
  handleUpdate(update: TelegramUpdate): Promise<void>
}

interface ParsedBotCommand {
  command: string
  argument: string
}

/**
 * Memverifikasi header X-Telegram-Bot-Api-Secret-Token dengan perbandingan constant-time
 * agar aman terhadap timing attack sekaligus menghindari RangeError saat panjang berbeda.
 */
export function verifyWebhookSecret(
  headerValue: string | null,
  expectedSecret: string,
): boolean {
  if (!headerValue || !expectedSecret) {
    return false
  }
  const actualBuf = Buffer.from(headerValue, 'utf8')
  const expectedBuf = Buffer.from(expectedSecret, 'utf8')
  if (actualBuf.length !== expectedBuf.length) {
    return false
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf)
}

function parseBotCommand(text: string): ParsedBotCommand | null {
  const match = /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i.exec(text)
  if (!match) return null
  return {
    command: match[1].toLowerCase(),
    argument: (match[2] ?? '').trim(),
  }
}

function buildManualFallbackSummary(messages: readonly TriageMessageTurn[]): string {
  const userTexts = messages
    .filter((turn) => turn.role === 'user')
    .map((turn) => turn.text.trim())
    .filter((text) => text.length > 0)

  const combined = userTexts.join(' | ').replace(/\s+/g, ' ').trim()
  if (combined.length <= MAX_FALLBACK_SUMMARY_LENGTH) {
    return combined || 'Laporan kendala IT (triase manual)'
  }
  return `${combined.slice(0, MAX_FALLBACK_SUMMARY_LENGTH - 3)}...`
}

function extractFirstUserMessage(
  messages: readonly TriageMessageTurn[],
  fallbackText: string,
): string {
  const firstUserTurn = messages.find(
    (turn) => turn.role === 'user' && turn.text.trim().length > 0,
  )
  return firstUserTurn?.text.trim() ?? fallbackText
}

export function createTelegramWebhookHandler(
  deps: TelegramWebhookHandlerDeps,
): TelegramWebhookHandler {
  const { db, telegram, triageRunner } = deps
  const configuredItGroupId = (deps.itGroupId ?? '').trim()
  const getNow = deps.now ?? (() => new Date())

  async function findReporterByTelegramUserId(
    telegramUserId: string,
  ): Promise<TelegramReporterRecord | null> {
    const [reporter] = await db
      .select()
      .from(telegramReporters)
      .where(eq(telegramReporters.telegramUserId, telegramUserId))
      .limit(1)
    return reporter ?? null
  }

  async function syncReporterChatMetadata(
    reporter: TelegramReporterRecord,
    chatId: string,
    username: string | null,
    now: Date,
  ): Promise<TelegramReporterRecord> {
    const nextUsername = username ?? reporter.telegramUsername
    if (
      reporter.telegramChatId === chatId &&
      reporter.telegramUsername === nextUsername
    ) {
      return reporter
    }

    const [updated] = await db
      .update(telegramReporters)
      .set({
        telegramChatId: chatId,
        telegramUsername: nextUsername,
        updatedAt: now,
      })
      .where(eq(telegramReporters.id, reporter.id))
      .returning()

    return updated ?? reporter
  }

  async function findActiveSession(
    reporterId: string,
  ): Promise<TriageSessionRecord | null> {
    const [session] = await db
      .select()
      .from(triageSessions)
      .where(
        and(
          eq(triageSessions.reporterId, reporterId),
          inArray(triageSessions.status, [...ACTIVE_SESSION_STATUSES]),
        ),
      )
      .orderBy(desc(triageSessions.updatedAt))
      .limit(1)
    return session ?? null
  }

  async function clearInlineKeyboardSafely(
    callbackQuery: TelegramCallbackQuery,
  ): Promise<void> {
    if (!callbackQuery.message) return
    try {
      await telegram.editMessageReplyMarkup(
        String(callbackQuery.message.chat.id),
        callbackQuery.message.message_id,
      )
    } catch (error) {
      logger.warn(
        {
          error,
          chatId: callbackQuery.message.chat.id,
          messageId: callbackQuery.message.message_id,
        },
        'Failed to clear Telegram inline keyboard markup',
      )
    }
  }

  async function runTriageSafely(
    conversationMessages: readonly TriageMessageTurn[],
    clarificationCount: number,
    reporterLocation: string,
  ): Promise<TriageRunResult> {
    const startedAt = Date.now()
    try {
      return await triageRunner({
        conversationMessages,
        clarificationCount,
        reporterLocation,
      })
    } catch (error) {
      logger.error(
        { error, clarificationCount },
        'Unexpected exception thrown by triageRunner; falling back to manual triage',
      )
      return {
        kind: 'fallback',
        errorCode: 'API_ERROR',
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Galat tak terduga saat menjalankan mesin triase',
        modelName: 'unknown',
        latencyMs: Date.now() - startedAt,
      }
    }
  }

  async function sendItGroupNotificationAndStoreMessageId(
    ticketId: string,
    ticketCode: string,
    notificationText: string,
  ): Promise<void> {
    if (!configuredItGroupId) {
      return
    }
    try {
      const sent = await telegram.sendItGroupNotification(
        notificationText,
        configuredItGroupId,
      )
      if (sent) {
        await db
          .update(tickets)
          .set({
            telegramGroupMessageId: String(sent.messageId),
            updatedAt: getNow(),
          })
          .where(eq(tickets.id, ticketId))
      }
    } catch (error) {
      // Tiket sudah tersimpan atomik; kegagalan kirim ke grup IT dicatat agar tidak membatalkan respons ke pelapor
      logger.warn(
        { error, ticketId, ticketCode, itGroupId: configuredItGroupId },
        'Failed to deliver IT group notification after ticket creation',
      )
    }
  }

  async function handleStartCommand(
    message: TelegramMessage,
    inviteCode: string,
    chatId: string,
    now: Date,
  ): Promise<void> {
    if (!message.from) return
    const telegramUserId = String(message.from.id)
    const telegramUsername = message.from.username ?? null

    if (inviteCode.length > 0) {
      const activation = await activateReporterWithInvitation(db, {
        code: inviteCode,
        telegramUserId,
        telegramChatId: chatId,
        telegramUsername,
        firstName: message.from.first_name,
        lastName: message.from.last_name,
        now,
      })

      switch (activation.status) {
        case 'activated':
          await telegram.sendMessage(
            chatId,
            formatActivationSuccessMessage(
              activation.reporter.fullName,
              activation.reporter.locationUnit,
            ),
          )
          return
        case 'awaiting_name':
          await telegram.sendMessage(
            chatId,
            formatAskFullNameMessage(activation.reporter.locationUnit),
          )
          return
        case 'already_active':
          await telegram.sendMessage(
            chatId,
            formatWelcomeBackMessage(
              activation.reporter.fullName,
              activation.reporter.locationUnit,
            ),
          )
          return
        case 'reporter_inactive':
          await telegram.sendMessage(
            chatId,
            formatUnregisteredOrInactiveMessage(true),
          )
          return
        case 'invalid_code':
        case 'inactive':
        case 'expired':
        case 'exhausted':
          await telegram.sendMessage(
            chatId,
            formatInvitationErrorMessage(activation.status),
          )
          return
      }
    }

    const existing = await findReporterByTelegramUserId(telegramUserId)
    if (!existing) {
      await telegram.sendMessage(
        chatId,
        formatUnregisteredOrInactiveMessage(false),
      )
      return
    }
    if (!existing.isActive) {
      await telegram.sendMessage(
        chatId,
        formatUnregisteredOrInactiveMessage(true),
      )
      return
    }

    const synced = await syncReporterChatMetadata(
      existing,
      chatId,
      telegramUsername,
      now,
    )
    if (synced.onboardingState === 'awaiting_name') {
      await telegram.sendMessage(
        chatId,
        formatAskFullNameMessage(synced.locationUnit),
      )
      return
    }

    await telegram.sendMessage(
      chatId,
      formatWelcomeBackMessage(synced.fullName, synced.locationUnit),
    )
  }

  async function handleCancelCommand(
    reporter: TelegramReporterRecord,
    chatId: string,
    now: Date,
  ): Promise<void> {
    const cancelledRows = await db
      .update(triageSessions)
      .set({
        status: 'cancelled',
        updatedAt: now,
      })
      .where(
        and(
          eq(triageSessions.reporterId, reporter.id),
          inArray(triageSessions.status, [...ACTIVE_SESSION_STATUSES]),
        ),
      )
      .returning({ id: triageSessions.id })

    if (cancelledRows.length > 0) {
      await telegram.sendMessage(chatId, formatSessionCancelledMessage())
      return
    }

    await telegram.sendMessage(chatId, formatNoActiveSessionToCancelMessage())
  }

  async function handleStatusCommand(
    reporter: TelegramReporterRecord,
    chatId: string,
  ): Promise<void> {
    const recentTickets = await db
      .select({
        ticketCode: tickets.ticketCode,
        status: tickets.status,
        prioritas: tickets.prioritas,
        kategori: tickets.kategori,
        ringkasanMasalah: tickets.ringkasanMasalah,
        catatanPenyelesaian: tickets.catatanPenyelesaian,
        createdAt: tickets.createdAt,
      })
      .from(tickets)
      .where(
        and(
          eq(tickets.reporterId, reporter.id),
          ne(tickets.status, 'cancelled'),
        ),
      )
      .orderBy(desc(tickets.createdAt))
      .limit(STATUS_HISTORY_LIMIT)

    await telegram.sendMessage(
      chatId,
      formatReporterTicketStatusList(recentTickets),
    )
  }

  async function handleProblemTextMessage(
    reporter: TelegramReporterRecord,
    chatId: string,
    text: string,
    telegramMessageId: number,
    now: Date,
  ): Promise<void> {
    let session = await findActiveSession(reporter.id)

    if (
      session &&
      (session.status === 'awaiting_confirmation' ||
        session.status === 'manual_fallback_confirmation')
    ) {
      await telegram.sendMessage(chatId, formatPendingDraftReminderMessage())
      return
    }

    const isAdditionalNote = session?.status === 'awaiting_additional_note'

    if (!session) {
      const [createdSession] = await db
        .insert(triageSessions)
        .values({
          reporterId: reporter.id,
          telegramChatId: chatId,
          status: 'collecting',
          clarificationCount: 0,
          conversationMessages: [],
          triageMode: 'llm_auto',
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      if (!createdSession) {
        throw new Error('Gagal membuat sesi percakapan triase baru')
      }
      session = createdSession
    }

    const userTurn: TriageMessageTurn = {
      role: 'user',
      text,
      timestamp: now.toISOString(),
      telegramMessageId,
    }
    const updatedMessages: TriageMessageTurn[] = [
      ...session.conversationMessages,
      userTurn,
    ]

    // Saat pelapor menambah keterangan pascadraf, server menutup putaran klarifikasi agar langsung memperbarui draf
    const effectiveClarificationCount = isAdditionalNote
      ? MAX_CLARIFICATION_ROUNDS
      : session.clarificationCount

    const triageResult = await runTriageSafely(
      updatedMessages,
      effectiveClarificationCount,
      reporter.locationUnit,
    )

    if (triageResult.kind === 'fallback') {
      const fallbackSummary = buildManualFallbackSummary(updatedMessages)

      await db.transaction(async (tx) => {
        await tx.insert(systemErrorLogs).values({
          source: 'gemini_triage',
          severity: 'error',
          errorCode: triageResult.errorCode,
          message: triageResult.errorMessage,
          contextJson: {
            modelName: triageResult.modelName,
            latencyMs: triageResult.latencyMs,
            clarificationCount: session.clarificationCount,
            reporterLocation: reporter.locationUnit,
          },
          sessionId: session.id,
          createdAt: now,
        })

        await tx
          .update(triageSessions)
          .set({
            conversationMessages: updatedMessages,
            triageMode: 'manual_fallback',
            status: 'manual_fallback_confirmation',
            draftKategori: null,
            draftDampak: null,
            draftUrgensi: null,
            draftPrioritas: MANUAL_FALLBACK_PRIORITY,
            draftRingkasan: fallbackSummary,
            draftAlasan:
              'Fallback manual karena layanan triase otomatis mengalami gangguan.',
            lastQuestion: null,
            updatedAt: now,
          })
          .where(eq(triageSessions.id, session.id))
      })

      const fallbackCard = formatManualFallbackConfirmationCard({
        sessionId: session.id,
        ringkasanMasalah: fallbackSummary,
      })
      await telegram.sendMessage(chatId, fallbackCard.text, {
        replyMarkup: fallbackCard.replyMarkup,
      })
      return
    }

    const { decision } = triageResult
    const canAskClarification =
      !isAdditionalNote &&
      session.clarificationCount < MAX_CLARIFICATION_ROUNDS &&
      decision.shouldAskClarification &&
      decision.pertanyaanKlarifikasi !== null

    const clarificationCappedByServer =
      decision.clarificationCappedByServer ||
      (!isAdditionalNote &&
        session.clarificationCount >= MAX_CLARIFICATION_ROUNDS &&
        decision.shouldAskClarification)

    const snapshotStage: TriageSnapshotStage =
      session.clarificationCount === 0 && !isAdditionalNote
        ? 'first_message'
        : 'post_clarification'

    const snapshotRoundNumber = isAdditionalNote
      ? Math.max(session.clarificationCount, 1)
      : session.clarificationCount

    const nextClarificationCount = canAskClarification
      ? session.clarificationCount + 1
      : session.clarificationCount

    const finalMessages: TriageMessageTurn[] =
      canAskClarification && decision.pertanyaanKlarifikasi
        ? [
            ...updatedMessages,
            {
              role: 'assistant',
              text: decision.pertanyaanKlarifikasi,
              timestamp: now.toISOString(),
            },
          ]
        : updatedMessages

    const nextStatus: TriageSessionStatus = canAskClarification
      ? 'awaiting_clarification'
      : 'awaiting_confirmation'

    await db.transaction(async (tx) => {
      await tx.insert(triageSnapshots).values({
        sessionId: session.id,
        ticketId: null,
        stage: snapshotStage,
        roundNumber: snapshotRoundNumber,
        modelName: triageResult.modelName,
        kategori: decision.kategori,
        dampak: decision.dampak,
        urgensi: decision.urgensi,
        prioritas: decision.prioritas,
        butuhKlarifikasi: canAskClarification,
        pertanyaanKlarifikasi: canAskClarification
          ? decision.pertanyaanKlarifikasi
          : null,
        ringkasanMasalah: decision.ringkasanMasalah,
        alasanSingkat: decision.alasanSingkat,
        rawResponseJson: triageResult.rawResponseJson,
        latencyMs: triageResult.latencyMs,
        createdAt: now,
      })

      await tx
        .update(triageSessions)
        .set({
          conversationMessages: finalMessages,
          status: nextStatus,
          clarificationCount: nextClarificationCount,
          triageMode: 'llm_auto',
          draftKategori: decision.kategori,
          draftDampak: decision.dampak,
          draftUrgensi: decision.urgensi,
          draftPrioritas: decision.prioritas,
          draftRingkasan: decision.ringkasanMasalah,
          draftAlasan: decision.alasanSingkat,
          lastQuestion: canAskClarification
            ? decision.pertanyaanKlarifikasi
            : null,
          updatedAt: now,
        })
        .where(eq(triageSessions.id, session.id))
    })

    if (canAskClarification && decision.pertanyaanKlarifikasi) {
      await telegram.sendMessage(
        chatId,
        formatClarificationQuestionMessage(
          decision.pertanyaanKlarifikasi,
          nextClarificationCount,
          MAX_CLARIFICATION_ROUNDS,
        ),
      )
      return
    }

    const draftCard = formatDraftConfirmationCard({
      sessionId: session.id,
      ringkasanMasalah: decision.ringkasanMasalah,
      kategori: decision.kategori,
      dampak: decision.dampak,
      urgensi: decision.urgensi,
      prioritas: decision.prioritas,
      clarificationCappedByServer,
    })

    await telegram.sendMessage(chatId, draftCard.text, {
      replyMarkup: draftCard.replyMarkup,
    })
  }

  async function handleMessage(message: TelegramMessage): Promise<void> {
    // Abaikan pesan dari grup/channel atau dari bot lain agar bot tidak membalas obrolan grup IT
    if (message.chat.type !== 'private') {
      return
    }
    if (!message.from || message.from.is_bot) {
      return
    }

    const now = getNow()
    const chatId = String(message.chat.id)
    const telegramUserId = String(message.from.id)
    const telegramUsername = message.from.username ?? null
    const text = message.text?.trim() ?? ''

    if (text.length > 0) {
      const parsedCommand = parseBotCommand(text)
      if (parsedCommand?.command === 'start') {
        await handleStartCommand(message, parsedCommand.argument, chatId, now)
        return
      }
    }

    const existingReporter = await findReporterByTelegramUserId(telegramUserId)
    if (!existingReporter) {
      await telegram.sendMessage(
        chatId,
        formatUnregisteredOrInactiveMessage(false),
      )
      return
    }
    if (!existingReporter.isActive) {
      await telegram.sendMessage(
        chatId,
        formatUnregisteredOrInactiveMessage(true),
      )
      return
    }

    const reporter = await syncReporterChatMetadata(
      existingReporter,
      chatId,
      telegramUsername,
      now,
    )

    if (text.length === 0) {
      await telegram.sendMessage(chatId, formatUnsupportedMessageTypeMessage())
      return
    }

    if (reporter.onboardingState === 'awaiting_name') {
      if (text.startsWith('/')) {
        await telegram.sendMessage(
          chatId,
          formatAskFullNameMessage(reporter.locationUnit),
        )
        return
      }
      const completed = await completeReporterOnboardingName(
        db,
        reporter.id,
        text,
        now,
      )
      if (!completed.ok) {
        await telegram.sendMessage(chatId, formatInvalidFullNameMessage())
        return
      }
      await telegram.sendMessage(
        chatId,
        formatOnboardingCompleteMessage(
          completed.reporter.fullName,
          completed.reporter.locationUnit,
        ),
      )
      return
    }

    const parsedCommand = parseBotCommand(text)
    if (parsedCommand) {
      switch (parsedCommand.command) {
        case 'batal':
          await handleCancelCommand(reporter, chatId, now)
          return
        case 'status':
          await handleStatusCommand(reporter, chatId)
          return
        default:
          await telegram.sendMessage(chatId, formatUnknownCommandMessage())
          return
      }
    }

    await handleProblemTextMessage(
      reporter,
      chatId,
      text,
      message.message_id,
      now,
    )
  }

  async function handleConfirmAutoTicket(
    callbackQuery: TelegramCallbackQuery,
    reporter: TelegramReporterRecord,
    session: TriageSessionRecord,
    chatId: string,
    now: Date,
  ): Promise<void> {
    if (session.status === 'completed') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Tiket ini sudah dikonfirmasi sebelumnya.',
      )
      await clearInlineKeyboardSafely(callbackQuery)
      return
    }
    if (session.status === 'cancelled') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Sesi laporan ini sudah dibatalkan.',
      )
      await clearInlineKeyboardSafely(callbackQuery)
      return
    }
    if (
      session.status !== 'awaiting_confirmation' ||
      !session.draftKategori ||
      !session.draftDampak ||
      !session.draftUrgensi ||
      !session.draftPrioritas ||
      !session.draftRingkasan
    ) {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Draf tiket belum siap untuk dikonfirmasi.',
      )
      return
    }

    const txResult = await db.transaction(async (tx) => {
      // Pembaruan status bersyarat menjamin idempotensi saat pelapor menekan tombol dua kali secara bersamaan
      const [claimed] = await tx
        .update(triageSessions)
        .set({
          status: 'completed',
          completedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(triageSessions.id, session.id),
            eq(triageSessions.status, 'awaiting_confirmation'),
          ),
        )
        .returning()

      if (!claimed) {
        return { kind: 'already_processed' as const }
      }

      if (
        !claimed.draftKategori ||
        !claimed.draftDampak ||
        !claimed.draftUrgensi ||
        !claimed.draftPrioritas ||
        !claimed.draftRingkasan
      ) {
        throw new Error('Bidang draf triase tidak lengkap saat konfirmasi tiket')
      }

      const ticketCode = await nextTicketCode(tx, now.getFullYear())
      const pesanAwal = extractFirstUserMessage(
        claimed.conversationMessages,
        claimed.draftRingkasan,
      )
      const transkripLengkap = formatFullTranscript(
        claimed.conversationMessages,
      )

      const [createdTicket] = await tx
        .insert(tickets)
        .values({
          ticketCode,
          sessionId: claimed.id,
          reporterId: reporter.id,
          status: 'open',
          triageMode: 'llm_auto',
          kategori: claimed.draftKategori,
          dampak: claimed.draftDampak,
          urgensi: claimed.draftUrgensi,
          prioritas: claimed.draftPrioritas,
          ringkasanMasalah: claimed.draftRingkasan,
          alasanTriase: claimed.draftAlasan,
          pesanAwal,
          transkripLengkap,
          jumlahKlarifikasi: claimed.clarificationCount,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      if (!createdTicket) {
        throw new Error('Gagal menyimpan tiket baru ke basis data')
      }

      await tx
        .update(triageSnapshots)
        .set({ ticketId: createdTicket.id })
        .where(eq(triageSnapshots.sessionId, claimed.id))

      return {
        kind: 'created' as const,
        ticket: createdTicket,
        kategori: claimed.draftKategori,
        dampak: claimed.draftDampak,
        urgensi: claimed.draftUrgensi,
        prioritas: claimed.draftPrioritas,
        ringkasanMasalah: claimed.draftRingkasan,
      }
    })

    if (txResult.kind === 'already_processed') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Tiket ini sudah dikonfirmasi sebelumnya.',
      )
      await clearInlineKeyboardSafely(callbackQuery)
      return
    }

    await telegram.answerCallbackQuery(callbackQuery.id, 'Tiket berhasil dibuat.')
    await clearInlineKeyboardSafely(callbackQuery)

    await telegram.sendMessage(
      chatId,
      formatTicketCreatedForReporter({
        ticketCode: txResult.ticket.ticketCode,
        ringkasanMasalah: txResult.ringkasanMasalah,
        prioritas: txResult.prioritas,
        kategori: txResult.kategori,
        isManualFallback: false,
      }),
    )

    await sendItGroupNotificationAndStoreMessageId(
      txResult.ticket.id,
      txResult.ticket.ticketCode,
      formatItGroupNewTicketNotification({
        ticketCode: txResult.ticket.ticketCode,
        prioritas: txResult.prioritas,
        kategori: txResult.kategori,
        dampak: txResult.dampak,
        urgensi: txResult.urgensi,
        reporterName: reporter.fullName,
        locationUnit: reporter.locationUnit,
        ringkasanMasalah: txResult.ringkasanMasalah,
      }),
    )
  }

  async function handleConfirmManualTicket(
    callbackQuery: TelegramCallbackQuery,
    reporter: TelegramReporterRecord,
    session: TriageSessionRecord,
    chatId: string,
    now: Date,
  ): Promise<void> {
    if (session.status === 'completed') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Laporan manual ini sudah dikonfirmasi sebelumnya.',
      )
      await clearInlineKeyboardSafely(callbackQuery)
      return
    }
    if (session.status === 'cancelled') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Sesi laporan ini sudah dibatalkan.',
      )
      await clearInlineKeyboardSafely(callbackQuery)
      return
    }
    if (session.status !== 'manual_fallback_confirmation') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Sesi laporan manual tidak aktif.',
      )
      return
    }

    const txResult = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(triageSessions)
        .set({
          status: 'completed',
          completedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(triageSessions.id, session.id),
            eq(triageSessions.status, 'manual_fallback_confirmation'),
          ),
        )
        .returning()

      if (!claimed) {
        return { kind: 'already_processed' as const }
      }

      const ticketCode = await nextTicketCode(tx, now.getFullYear())
      const fallbackSummary =
        claimed.draftRingkasan ??
        buildManualFallbackSummary(claimed.conversationMessages)
      const pesanAwal = extractFirstUserMessage(
        claimed.conversationMessages,
        fallbackSummary,
      )
      const transkripLengkap = formatFullTranscript(
        claimed.conversationMessages,
      )

      const [createdTicket] = await tx
        .insert(tickets)
        .values({
          ticketCode,
          sessionId: claimed.id,
          reporterId: reporter.id,
          status: 'open',
          triageMode: 'manual_fallback',
          kategori: null,
          dampak: null,
          urgensi: null,
          prioritas: MANUAL_FALLBACK_PRIORITY,
          ringkasanMasalah: fallbackSummary,
          alasanTriase: claimed.draftAlasan,
          pesanAwal,
          transkripLengkap,
          jumlahKlarifikasi: claimed.clarificationCount,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      if (!createdTicket) {
        throw new Error('Gagal menyimpan tiket manual fallback ke basis data')
      }

      await tx
        .update(triageSnapshots)
        .set({ ticketId: createdTicket.id })
        .where(eq(triageSnapshots.sessionId, claimed.id))

      await tx
        .update(systemErrorLogs)
        .set({ ticketId: createdTicket.id })
        .where(eq(systemErrorLogs.sessionId, claimed.id))

      return {
        kind: 'created' as const,
        ticket: createdTicket,
        ringkasanMasalah: fallbackSummary,
      }
    })

    if (txResult.kind === 'already_processed') {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Laporan manual ini sudah dikonfirmasi sebelumnya.',
      )
      await clearInlineKeyboardSafely(callbackQuery)
      return
    }

    await telegram.answerCallbackQuery(
      callbackQuery.id,
      'Laporan manual berhasil dibuat.',
    )
    await clearInlineKeyboardSafely(callbackQuery)

    await telegram.sendMessage(
      chatId,
      formatTicketCreatedForReporter({
        ticketCode: txResult.ticket.ticketCode,
        ringkasanMasalah: txResult.ringkasanMasalah,
        prioritas: MANUAL_FALLBACK_PRIORITY,
        kategori: null,
        isManualFallback: true,
      }),
    )

    await sendItGroupNotificationAndStoreMessageId(
      txResult.ticket.id,
      txResult.ticket.ticketCode,
      formatItGroupManualFallbackNotification({
        ticketCode: txResult.ticket.ticketCode,
        prioritas: MANUAL_FALLBACK_PRIORITY,
        reporterName: reporter.fullName,
        locationUnit: reporter.locationUnit,
        ringkasanMasalah: txResult.ringkasanMasalah,
      }),
    )
  }

  async function handleCallbackQuery(
    callbackQuery: TelegramCallbackQuery,
  ): Promise<void> {
    const now = getNow()
    const parsed = parseTriageCallbackData(callbackQuery.data)
    if (!parsed) {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Tindakan tombol tidak dikenali.',
      )
      return
    }

    const reporter = await findReporterByTelegramUserId(
      String(callbackQuery.from.id),
    )
    if (!reporter || !reporter.isActive) {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Akun Telegram Anda belum aktif.',
      )
      return
    }

    const [session] = await db
      .select()
      .from(triageSessions)
      .where(
        and(
          eq(triageSessions.id, parsed.sessionId),
          eq(triageSessions.reporterId, reporter.id),
        ),
      )
      .limit(1)

    if (!session) {
      await telegram.answerCallbackQuery(
        callbackQuery.id,
        'Sesi pelaporan tidak ditemukan.',
      )
      return
    }

    const chatId = callbackQuery.message
      ? String(callbackQuery.message.chat.id)
      : reporter.telegramChatId

    switch (parsed.action) {
      case 'confirm':
        await handleConfirmAutoTicket(callbackQuery, reporter, session, chatId, now)
        return
      case 'confirm_manual':
        await handleConfirmManualTicket(
          callbackQuery,
          reporter,
          session,
          chatId,
          now,
        )
        return
      case 'add_note': {
        if (session.status !== 'awaiting_confirmation') {
          await telegram.answerCallbackQuery(
            callbackQuery.id,
            'Sesi tidak berada pada tahap konfirmasi draf.',
          )
          return
        }
        await db
          .update(triageSessions)
          .set({
            status: 'awaiting_additional_note',
            updatedAt: now,
          })
          .where(eq(triageSessions.id, session.id))

        await telegram.answerCallbackQuery(
          callbackQuery.id,
          'Silakan ketik keterangan tambahan.',
        )
        await clearInlineKeyboardSafely(callbackQuery)
        await telegram.sendMessage(chatId, formatAddNotePromptMessage())
        return
      }
      case 'cancel': {
        if (session.status === 'completed') {
          await telegram.answerCallbackQuery(
            callbackQuery.id,
            'Tiket sudah dibuat sehingga sesi tidak dapat dibatalkan di sini.',
          )
          await clearInlineKeyboardSafely(callbackQuery)
          return
        }
        if (session.status === 'cancelled') {
          await telegram.answerCallbackQuery(
            callbackQuery.id,
            'Sesi laporan sudah dibatalkan sebelumnya.',
          )
          await clearInlineKeyboardSafely(callbackQuery)
          return
        }
        await db
          .update(triageSessions)
          .set({
            status: 'cancelled',
            updatedAt: now,
          })
          .where(eq(triageSessions.id, session.id))

        await telegram.answerCallbackQuery(
          callbackQuery.id,
          'Sesi pelaporan dibatalkan.',
        )
        await clearInlineKeyboardSafely(callbackQuery)
        await telegram.sendMessage(chatId, formatSessionCancelledMessage())
        return
      }
    }
  }

  async function handleUpdate(update: TelegramUpdate): Promise<void> {
    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query)
      return
    }
    if (update.message) {
      await handleMessage(update.message)
    }
  }

  return {
    handleUpdate,
  }
}
