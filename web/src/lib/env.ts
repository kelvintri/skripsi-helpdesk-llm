import { z } from 'zod'

const geminiEnvSchema = z.object({
  apiKey: z.string().trim().min(1, 'GEMINI_API_KEY belum diatur'),
  model: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  timeoutMs: z.coerce.number().int().min(1000).max(60000).default(15000),
  maxRetries: z.coerce.number().int().min(0).max(3).default(2),
})

const telegramEnvSchema = z.object({
  botToken: z.string().trim().min(1, 'TELEGRAM_BOT_TOKEN belum diatur'),
  botUsername: z.string().trim().default(''),
  webhookSecret: z.string().trim().min(1, 'TELEGRAM_WEBHOOK_SECRET belum diatur'),
  itGroupId: z.string().trim().default(''),
  apiBaseUrl: z.string().trim().url().default('https://api.telegram.org'),
})

export type GeminiConfig = z.infer<typeof geminiEnvSchema>
export type TelegramConfig = z.infer<typeof telegramEnvSchema>

export function getGeminiConfig(
  env: Record<string, string | undefined> = process.env,
): GeminiConfig {
  return geminiEnvSchema.parse({
    apiKey: env.GEMINI_API_KEY ?? '',
    model: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    timeoutMs: env.GEMINI_TIMEOUT_MS || 15000,
    maxRetries: env.GEMINI_MAX_RETRIES || 2,
  })
}

export function getTelegramConfig(
  env: Record<string, string | undefined> = process.env,
): TelegramConfig {
  return telegramEnvSchema.parse({
    botToken: env.TELEGRAM_BOT_TOKEN ?? '',
    botUsername: env.TELEGRAM_BOT_USERNAME ?? '',
    webhookSecret: env.TELEGRAM_WEBHOOK_SECRET ?? '',
    itGroupId: env.TELEGRAM_IT_GROUP_ID ?? '',
    apiBaseUrl: env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org',
  })
}

export function getTelegramBotUsername(
  env: Record<string, string | undefined> = process.env,
): string {
  return (env.TELEGRAM_BOT_USERNAME ?? '').trim().replace(/^@/, '')
}
