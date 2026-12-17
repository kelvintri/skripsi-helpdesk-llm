import { z } from 'zod'

import { logger } from '#/lib/logger'
import {
  formatTicketStatusUpdateMessage,
  type TelegramInlineKeyboardButton,
  type TelegramInlineKeyboardMarkup,
  type TicketStatusUpdatePayload,
} from './telegram-messages'

export type {
  TelegramInlineKeyboardButton,
  TelegramInlineKeyboardMarkup,
  TicketStatusUpdatePayload,
}

// ============================================================================
// Skema Zod batas masuk payload Webhook Telegram Bot API
// ============================================================================

export const telegramUserSchema = z.object({
  id: z.number().int(),
  is_bot: z.boolean().optional(),
  first_name: z.string().default(''),
  last_name: z.string().optional(),
  username: z.string().optional(),
})

export const telegramChatSchema = z.object({
  id: z.number().int(),
  type: z.string().min(1),
  title: z.string().optional(),
})

export const telegramMessageSchema = z.object({
  message_id: z.number().int(),
  date: z.number().int().optional(),
  from: telegramUserSchema.optional(),
  chat: telegramChatSchema,
  text: z.string().optional(),
})

export const telegramCallbackMessageSchema = z.object({
  message_id: z.number().int(),
  chat: telegramChatSchema,
  text: z.string().optional(),
})

export const telegramCallbackQuerySchema = z.object({
  id: z.string().min(1),
  from: telegramUserSchema,
  message: telegramCallbackMessageSchema.optional(),
  data: z.string().optional(),
})

export const telegramUpdateSchema = z.object({
  update_id: z.number().int(),
  message: telegramMessageSchema.optional(),
  callback_query: telegramCallbackQuerySchema.optional(),
})

export type TelegramUser = z.infer<typeof telegramUserSchema>
export type TelegramChat = z.infer<typeof telegramChatSchema>
export type TelegramMessage = z.infer<typeof telegramMessageSchema>
export type TelegramCallbackQuery = z.infer<typeof telegramCallbackQuerySchema>
export type TelegramUpdate = z.infer<typeof telegramUpdateSchema>

// ============================================================================
// Antarmuka & Implementasi Gateway HTTP Telegram Bot API
// ============================================================================

export interface TelegramSendMessageOptions {
  replyMarkup?: TelegramInlineKeyboardMarkup
  parseMode?: 'HTML' | 'MarkdownV2'
}

export interface TelegramSentMessage {
  messageId: number
  chatId: string
}

export interface TelegramGateway {
  sendMessage(
    chatId: string,
    text: string,
    options?: TelegramSendMessageOptions,
  ): Promise<TelegramSentMessage>
  answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void>
  editMessageReplyMarkup(
    chatId: string,
    messageId: number,
    replyMarkup?: TelegramInlineKeyboardMarkup,
  ): Promise<void>
  sendItGroupNotification(
    text: string,
    groupId?: string,
  ): Promise<TelegramSentMessage | null>
  sendTicketStatusUpdate(
    chatId: string,
    payload: TicketStatusUpdatePayload,
  ): Promise<TelegramSentMessage>
}

export interface TelegramGatewayConfig {
  botToken: string
  apiBaseUrl?: string
  itGroupId?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export class TelegramApiError extends Error {
  readonly method: string
  readonly statusCode: number
  readonly description: string

  constructor(method: string, statusCode: number, description: string) {
    super(`Telegram API ${method} gagal (${statusCode}): ${description}`)
    this.name = 'TelegramApiError'
    this.method = method
    this.statusCode = statusCode
    this.description = description
  }
}

interface TelegramApiEnvelope<TResult> {
  ok: boolean
  result?: TResult
  error_code?: number
  description?: string
}

interface TelegramApiMessageResult {
  message_id: number
  chat?: {
    id: number
  }
}

const DEFAULT_API_BASE_URL = 'https://api.telegram.org'
const DEFAULT_TIMEOUT_MS = 10_000

export function createTelegramGateway(
  config: TelegramGatewayConfig,
): TelegramGateway {
  const baseUrl = (config.apiBaseUrl || DEFAULT_API_BASE_URL).replace(
    /\/+$/,
    '',
  )
  const botToken = config.botToken.trim()
  const defaultItGroupId = (config.itGroupId ?? '').trim()
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const fetchFn = config.fetchImpl ?? fetch

  async function callApi<TResult>(
    method: string,
    body: Record<string, unknown>,
  ): Promise<TResult> {
    const endpoint = `${baseUrl}/bot${botToken}/${method}`
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })

    let envelope: TelegramApiEnvelope<TResult>
    try {
      envelope = (await response.json()) as TelegramApiEnvelope<TResult>
    } catch {
      throw new TelegramApiError(
        method,
        response.status,
        'Respons JSON dari Telegram Bot API tidak valid',
      )
    }

    if (!response.ok || !envelope.ok || envelope.result === undefined) {
      throw new TelegramApiError(
        method,
        envelope.error_code ?? response.status,
        envelope.description ?? response.statusText,
      )
    }

    return envelope.result
  }

  async function sendMessage(
    chatId: string,
    text: string,
    options?: TelegramSendMessageOptions,
  ): Promise<TelegramSentMessage> {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text,
    }
    if (options?.parseMode) {
      payload.parse_mode = options.parseMode
    }
    if (options?.replyMarkup) {
      payload.reply_markup = options.replyMarkup
    }

    const result = await callApi<TelegramApiMessageResult>(
      'sendMessage',
      payload,
    )
    return {
      messageId: result.message_id,
      chatId: String(result.chat?.id ?? chatId),
    }
  }

  async function answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
  ): Promise<void> {
    const payload: Record<string, unknown> = {
      callback_query_id: callbackQueryId,
    }
    if (text) {
      payload.text = text
    }
    await callApi<boolean>('answerCallbackQuery', payload)
  }

  async function editMessageReplyMarkup(
    chatId: string,
    messageId: number,
    replyMarkup?: TelegramInlineKeyboardMarkup,
  ): Promise<void> {
    try {
      await callApi<unknown>('editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: replyMarkup ?? { inline_keyboard: [] },
      })
    } catch (error) {
      // Telegram mengembalikan galat "message is not modified" bila keyboard inline sudah dibersihkan sebelumnya
      if (
        error instanceof TelegramApiError &&
        error.description.toLowerCase().includes('message is not modified')
      ) {
        return
      }
      throw error
    }
  }

  async function sendItGroupNotification(
    text: string,
    groupId?: string,
  ): Promise<TelegramSentMessage | null> {
    const targetGroupId = (groupId ?? defaultItGroupId).trim()
    if (!targetGroupId) {
      logger.warn(
        { hasDefaultGroupId: Boolean(defaultItGroupId) },
        'Telegram IT group notification skipped because group ID is unset',
      )
      return null
    }
    return sendMessage(targetGroupId, text)
  }

  async function sendTicketStatusUpdate(
    chatId: string,
    payload: TicketStatusUpdatePayload,
  ): Promise<TelegramSentMessage> {
    const messageText = formatTicketStatusUpdateMessage(payload)
    return sendMessage(chatId, messageText)
  }

  return {
    sendMessage,
    answerCallbackQuery,
    editMessageReplyMarkup,
    sendItGroupNotification,
    sendTicketStatusUpdate,
  }
}

// ============================================================================
// Helper Notifikasi Perubahan Status untuk Mutasi Dasbor Web (Fase 3)
// ============================================================================

export interface NotifyReporterStatusChangeInput
  extends TicketStatusUpdatePayload {
  chatId: string
}

export interface NotifyReporterStatusChangeOptions {
  env?: Record<string, string | undefined>
  gateway?: TelegramGateway
}

export type NotifyReporterStatusChangeResult =
  | { sent: true; messageId: number }
  | { sent: false; reason: 'bot_token_unset' | 'api_error' }

/**
 * Mengirim notifikasi perubahan status tiket ke pelapor secara aman (non-blocking terhadap mutasi dasbor).
 * Bila TELEGRAM_BOT_TOKEN belum diatur atau panggilan API gagal, fungsi mencatat peringatan tanpa melempar galat.
 */
export async function notifyReporterStatusChange(
  input: NotifyReporterStatusChangeInput,
  options?: NotifyReporterStatusChangeOptions,
): Promise<NotifyReporterStatusChangeResult> {
  const env = options?.env ?? process.env
  const botToken = (env.TELEGRAM_BOT_TOKEN ?? '').trim()

  if (!options?.gateway && !botToken) {
    logger.warn(
      {
        ticketCode: input.ticketCode,
        oldStatus: input.oldStatus,
        newStatus: input.newStatus,
      },
      'Skipped Telegram status notification because TELEGRAM_BOT_TOKEN is unset',
    )
    return { sent: false, reason: 'bot_token_unset' }
  }

  const gateway =
    options?.gateway ??
    createTelegramGateway({
      botToken,
      apiBaseUrl: env.TELEGRAM_API_BASE_URL || DEFAULT_API_BASE_URL,
      itGroupId: env.TELEGRAM_IT_GROUP_ID ?? '',
    })

  try {
    const sent = await gateway.sendTicketStatusUpdate(input.chatId, {
      ticketCode: input.ticketCode,
      ringkasanMasalah: input.ringkasanMasalah,
      oldStatus: input.oldStatus,
      newStatus: input.newStatus,
      catatanPenyelesaian: input.catatanPenyelesaian,
    })
    return { sent: true, messageId: sent.messageId }
  } catch (error) {
    logger.warn(
      {
        error,
        ticketCode: input.ticketCode,
        chatId: input.chatId,
        newStatus: input.newStatus,
      },
      'Failed to send Telegram ticket status notification',
    )
    return { sent: false, reason: 'api_error' }
  }
}
