import { config } from 'dotenv'

config({ path: ['.env.local', '.env'] })

interface TelegramResponse<T = unknown> {
  ok: boolean
  result?: T
  description?: string
  error_code?: number
}

interface WebhookInfo {
  url: string
  has_custom_certificate: boolean
  pending_update_count: number
  last_error_date?: number
  last_error_message?: string
  max_connections?: number
  allowed_updates?: string[]
}

async function callTelegram<T>(
  apiBaseUrl: string,
  botToken: string,
  method: string,
  payload?: Record<string, unknown>,
): Promise<T> {
  const endpoint = `${apiBaseUrl}/bot${botToken}/${method}`
  const response = await fetch(endpoint, {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await response.json()) as TelegramResponse<T>
  if (!response.ok || !body.ok) {
    throw new Error(
      `Telegram ${method} gagal (${response.status}): ${body.description ?? response.statusText}`,
    )
  }
  return body.result as T
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)
  const infoOnly = argv.includes('--info')
  const deleteMode = argv.includes('--delete')

  const botToken = (process.env.TELEGRAM_BOT_TOKEN ?? '').trim()
  const apiBaseUrl = (
    process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org'
  ).replace(/\/$/, '')

  if (!botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN belum diatur pada variabel lingkungan.')
  }

  if (infoOnly) {
    const info = await callTelegram<WebhookInfo>(
      apiBaseUrl,
      botToken,
      'getWebhookInfo',
    )
    console.log(JSON.stringify(info, null, 2))
    return
  }

  if (deleteMode) {
    await callTelegram<boolean>(apiBaseUrl, botToken, 'deleteWebhook', {
      drop_pending_updates: false,
    })
    console.log('[webhook] Webhook Telegram berhasil dihapus.')
    return
  }

  const baseUrl = (process.env.BETTER_AUTH_URL ?? '').trim().replace(/\/$/, '')
  const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim()

  if (!baseUrl.startsWith('https://')) {
    throw new Error(
      `BETTER_AUTH_URL wajib memakai HTTPS untuk setWebhook produksi (nilai saat ini: ${baseUrl || 'kosong'}).`,
    )
  }
  if (!webhookSecret) {
    throw new Error('TELEGRAM_WEBHOOK_SECRET belum diatur pada variabel lingkungan.')
  }

  const webhookUrl = `${baseUrl}/api/telegram/webhook`
  await callTelegram<boolean>(apiBaseUrl, botToken, 'setWebhook', {
    url: webhookUrl,
    secret_token: webhookSecret,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: false,
  })

  const info = await callTelegram<WebhookInfo>(
    apiBaseUrl,
    botToken,
    'getWebhookInfo',
  )
  console.log(`[webhook] Terdaftar aktif: ${info.url}`)
  console.log(`[webhook] Pending updates: ${info.pending_update_count}`)
  if (info.last_error_message) {
    console.warn(`[webhook] Catatan galat terakhir: ${info.last_error_message}`)
  }
}

main().catch((err) => {
  console.error('[webhook] Gagal:', err instanceof Error ? err.message : err)
  process.exit(1)
})
