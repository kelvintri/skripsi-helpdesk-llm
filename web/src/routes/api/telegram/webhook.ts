import { createFileRoute } from '@tanstack/react-router'

import { db } from '#/db'
import { getTelegramConfig } from '#/lib/env'
import { logger } from '#/lib/logger'
import {
  createTelegramGateway,
  telegramUpdateSchema,
} from '#/server/telegram/telegram-api'
import {
  createTelegramWebhookHandler,
  verifyWebhookSecret,
} from '#/server/telegram/webhook-handler'
import { runGeminiTriage } from '#/server/triage/triage-service'

export const Route = createFileRoute('/api/telegram/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET ?? '').trim()
        const providedSecret = request.headers.get(
          'x-telegram-bot-api-secret-token',
        )

        if (!verifyWebhookSecret(providedSecret, expectedSecret)) {
          logger.warn(
            { hasSecretHeader: Boolean(providedSecret) },
            'Rejected Telegram webhook request with invalid secret token',
          )
          return Response.json(
            { ok: false, error: 'Unauthorized' },
            { status: 401 },
          )
        }

        let rawBody: unknown
        try {
          rawBody = await request.json()
        } catch {
          return Response.json(
            { ok: false, error: 'Invalid JSON body' },
            { status: 400 },
          )
        }

        const parsedUpdate = telegramUpdateSchema.safeParse(rawBody)
        if (!parsedUpdate.success) {
          logger.warn(
            { issueCount: parsedUpdate.error.issues.length },
            'Rejected malformed Telegram update payload',
          )
          return Response.json(
            { ok: false, error: 'Invalid Telegram update payload' },
            { status: 400 },
          )
        }

        try {
          const config = getTelegramConfig()
          const telegram = createTelegramGateway(config)
          const handler = createTelegramWebhookHandler({
            db,
            telegram,
            triageRunner: runGeminiTriage,
            itGroupId: config.itGroupId,
          })

          await handler.handleUpdate(parsedUpdate.data)
          return Response.json({ ok: true }, { status: 200 })
        } catch (error) {
          logger.error(
            { error, updateId: parsedUpdate.data.update_id },
            'Unhandled error while processing Telegram webhook update',
          )
          return Response.json(
            { ok: false, error: 'Internal server error' },
            { status: 500 },
          )
        }
      },
    },
  },
})
