import { config } from 'dotenv'

// Muat .env.local lalu .env sebelum membaca kredensial bot lokal
config({ path: ['.env.local', '.env'] })

import { logger } from '../src/lib/logger'

interface TelegramPollingUpdate {
  update_id: number
  [key: string]: unknown
}

interface TelegramGetUpdatesResponse {
  ok: boolean
  result?: TelegramPollingUpdate[]
  error_code?: number
  description?: string
}

interface TelegramDeleteWebhookResponse {
  ok: boolean
  result?: boolean
  description?: string
}

const POLL_TIMEOUT_SECONDS = 25
const FETCH_TIMEOUT_MS = 35_000
const RETRY_DELAY_MS = 2_000

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort(): void {
      clearTimeout(timer)
      resolve()
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function deleteWebhookIfSet(
  telegramBaseUrl: string,
  botToken: string,
  signal: AbortSignal,
): Promise<void> {
  const endpoint = `${telegramBaseUrl}/bot${botToken}/deleteWebhook`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ drop_pending_updates: false }),
    signal,
  })
  const payload = (await response.json()) as TelegramDeleteWebhookResponse
  if (!response.ok || !payload.ok) {
    throw new Error(
      `deleteWebhook gagal (${response.status}): ${payload.description ?? response.statusText}`,
    )
  }
  logger.info({}, 'Cleared Telegram webhook before starting local dev long-polling')
}

async function pollUpdates(
  telegramBaseUrl: string,
  botToken: string,
  offset: number | undefined,
  shutdownSignal: AbortSignal,
): Promise<TelegramPollingUpdate[]> {
  const endpoint = `${telegramBaseUrl}/bot${botToken}/getUpdates`
  const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS)
  const combinedSignal = AbortSignal.any([shutdownSignal, timeoutSignal])

  const body: Record<string, unknown> = {
    timeout: POLL_TIMEOUT_SECONDS,
    allowed_updates: ['message', 'callback_query'],
  }
  if (offset !== undefined) {
    body.offset = offset
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: combinedSignal,
  })
  const payload = (await response.json()) as TelegramGetUpdatesResponse
  if (!response.ok || !payload.ok || !Array.isArray(payload.result)) {
    throw new Error(
      `getUpdates gagal (${payload.error_code ?? response.status}): ${payload.description ?? response.statusText}`,
    )
  }
  return payload.result
}

async function forwardUpdateToLocalWebhook(
  webhookUrl: string,
  webhookSecret: string,
  update: TelegramPollingUpdate,
  shutdownSignal: AbortSignal,
): Promise<void> {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Telegram-Bot-Api-Secret-Token': webhookSecret,
    },
    body: JSON.stringify(update),
    signal: AbortSignal.any([shutdownSignal, AbortSignal.timeout(30_000)]),
  })

  if (!response.ok) {
    const responseText = await response.text().catch(() => '')
    logger.warn(
      {
        updateId: update.update_id,
        status: response.status,
        responseText: responseText.slice(0, 300),
      },
      'Local webhook returned non-2xx status for forwarded Telegram update',
    )
    return
  }

  logger.info(
    { updateId: update.update_id, status: response.status },
    'Forwarded Telegram update to local webhook endpoint',
  )
}

async function main(): Promise<void> {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim()
  const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim()
  const telegramBaseUrl = (
    process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org'
  ).replace(/\/+$/, '')
  const appBaseUrl = (
    process.env.BETTER_AUTH_URL || 'http://localhost:3000'
  ).replace(/\/+$/, '')
  const webhookUrl = `${appBaseUrl}/api/telegram/webhook`

  if (!botToken) {
    throw new Error(
      'TELEGRAM_BOT_TOKEN belum diatur. Isi variabel tersebut di web/.env sebelum menjalankan pnpm telegram:dev.',
    )
  }
  if (!webhookSecret) {
    throw new Error(
      'TELEGRAM_WEBHOOK_SECRET belum diatur. Isi variabel tersebut di web/.env agar header webhook lokal terverifikasi.',
    )
  }

  const shutdownController = new AbortController()
  const requestShutdown = (): void => {
    logger.info({}, 'Stopping local Telegram dev polling forwarder')
    shutdownController.abort()
  }
  process.once('SIGINT', requestShutdown)
  process.once('SIGTERM', requestShutdown)

  await deleteWebhookIfSet(telegramBaseUrl, botToken, shutdownController.signal)

  logger.info(
    { webhookUrl, pollTimeoutSeconds: POLL_TIMEOUT_SECONDS },
    'Telegram dev polling forwarder started',
  )

  let nextOffset: number | undefined

  while (!shutdownController.signal.aborted) {
    try {
      const updates = await pollUpdates(
        telegramBaseUrl,
        botToken,
        nextOffset,
        shutdownController.signal,
      )

      for (const update of updates) {
        nextOffset = update.update_id + 1
        await forwardUpdateToLocalWebhook(
          webhookUrl,
          webhookSecret,
          update,
          shutdownController.signal,
        )
      }
    } catch (error) {
      if (shutdownController.signal.aborted) {
        break
      }
      logger.warn(
        { error, retryDelayMs: RETRY_DELAY_MS },
        'Telegram dev polling iteration failed; retrying after delay',
      )
      await sleep(RETRY_DELAY_MS, shutdownController.signal)
    }
  }
}

main().catch((error) => {
  logger.error({ error }, 'Telegram dev polling forwarder exited with error')
  process.exit(1)
})
