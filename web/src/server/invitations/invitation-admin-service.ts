import crypto from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '#/db'
import { invitations, telegramReporters, user } from '#/db/schema'
import {
  invitationModeSchema,
  type InvitationMode,
  type ReporterOnboardingState,
} from '#/domain/ticket'
import { getTelegramBotUsername } from '#/lib/env'
import { logger } from '#/lib/logger'

// Alfabet 32 karakter tanpa huruf/angka yang mudah tertukar (0/O, 1/I) agar bitmask & 31 bebas bias modulo
const INVITATION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_CODE_GENERATION_ATTEMPTS = 5
const MS_PER_DAY = 24 * 60 * 60 * 1000

export class InvitationServiceError extends Error {
  readonly status: 400 | 404 | 409

  constructor(status: 400 | 404 | 409, message: string) {
    super(message)
    this.name = 'InvitationServiceError'
    this.status = status
  }
}

export const createInvitationInputSchema = z.object({
  mode: invitationModeSchema,
  locationUnit: z
    .string()
    .trim()
    .min(1, 'Lokasi / unit kerja wajib diisi.')
    .max(120, 'Lokasi / unit kerja maksimal 120 karakter.'),
  prefilledName: z
    .string()
    .trim()
    .max(120, 'Nama karyawan maksimal 120 karakter.')
    .nullable()
    .optional(),
  maxUses: z
    .number()
    .int('Maksimal penggunaan harus berupa bilangan bulat.')
    .positive('Maksimal penggunaan harus lebih dari 0.')
    .max(10_000, 'Maksimal penggunaan terlalu besar.')
    .nullable()
    .optional(),
  expiresInDays: z
    .number()
    .int('Masa berlaku harus berupa bilangan bulat (hari).')
    .positive('Masa berlaku minimal 1 hari.')
    .max(3650, 'Masa berlaku maksimal 3650 hari.')
    .nullable()
    .optional(),
})

export type CreateInvitationInput = z.infer<typeof createInvitationInputSchema>

export const toggleInvitationActiveInputSchema = z.object({
  invitationId: z.string().uuid('ID undangan tidak valid.'),
  isActive: z.boolean(),
})

export type ToggleInvitationActiveInput = z.infer<
  typeof toggleInvitationActiveInputSchema
>

export const toggleReporterActiveInputSchema = z.object({
  reporterId: z.string().uuid('ID pelapor tidak valid.'),
  isActive: z.boolean(),
})

export type ToggleReporterActiveInput = z.infer<
  typeof toggleReporterActiveInputSchema
>

export interface InvitationListItem {
  id: string
  code: string
  mode: InvitationMode
  prefilledName: string | null
  locationUnit: string
  maxUses: number | null
  usedCount: number
  isActive: boolean
  expiresAt: string | null
  createdById: string | null
  createdByName: string | null
  createdAt: string
  telegramDeepLink: string
}

export interface TelegramReporterListItem {
  id: string
  telegramUserId: string
  telegramChatId: string
  telegramUsername: string | null
  fullName: string
  locationUnit: string
  onboardingState: ReporterOnboardingState
  invitationId: string | null
  isActive: boolean
  activatedAt: string
  createdAt: string
}

export interface InvitationsAndReportersResult {
  invitations: InvitationListItem[]
  telegramReporters: TelegramReporterListItem[]
  botUsername: string
}

export interface CreatedInvitationResult {
  invitation: InvitationListItem
  telegramDeepLink: string
}

export function buildTelegramDeepLink(
  code: string,
  botUsername: string,
): string {
  const cleanedUsername = botUsername.trim().replace(/^@/, '')
  if (cleanedUsername.length > 0) {
    return `https://t.me/${cleanedUsername}?start=${code}`
  }
  return `/start ${code}`
}

export function generateInvitationCode(): string {
  const bytes = crypto.randomBytes(8)
  let part1 = ''
  let part2 = ''
  for (let idx = 0; idx < 4; idx += 1) {
    part1 += INVITATION_CODE_ALPHABET[bytes[idx] & 31]
    part2 += INVITATION_CODE_ALPHABET[bytes[idx + 4] & 31]
  }
  return `INV-${part1}-${part2}`
}

function getPostgresErrorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) {
    return null
  }
  if ('code' in error && typeof error.code === 'string') {
    return error.code
  }
  if ('cause' in error) {
    return getPostgresErrorCode(error.cause)
  }
  return null
}

function formatZodErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Data masukan tidak valid.'
}

export async function listInvitationsAndReporters(
  db: Database,
  options?: { botUsername?: string },
): Promise<InvitationsAndReportersResult> {
  const botUsername = options?.botUsername ?? getTelegramBotUsername()

  const [invitationRows, reporterRows] = await Promise.all([
    db
      .select({
        id: invitations.id,
        code: invitations.code,
        mode: invitations.mode,
        prefilledName: invitations.prefilledName,
        locationUnit: invitations.locationUnit,
        maxUses: invitations.maxUses,
        usedCount: invitations.usedCount,
        isActive: invitations.isActive,
        expiresAt: invitations.expiresAt,
        createdById: invitations.createdById,
        createdByName: user.name,
        createdAt: invitations.createdAt,
      })
      .from(invitations)
      .leftJoin(user, eq(invitations.createdById, user.id))
      .orderBy(desc(invitations.createdAt)),
    db
      .select({
        id: telegramReporters.id,
        telegramUserId: telegramReporters.telegramUserId,
        telegramChatId: telegramReporters.telegramChatId,
        telegramUsername: telegramReporters.telegramUsername,
        fullName: telegramReporters.fullName,
        locationUnit: telegramReporters.locationUnit,
        onboardingState: telegramReporters.onboardingState,
        invitationId: telegramReporters.invitationId,
        isActive: telegramReporters.isActive,
        activatedAt: telegramReporters.activatedAt,
        createdAt: telegramReporters.createdAt,
      })
      .from(telegramReporters)
      .orderBy(desc(telegramReporters.createdAt)),
  ])

  return {
    invitations: invitationRows.map((row) => ({
      id: row.id,
      code: row.code,
      mode: row.mode,
      prefilledName: row.prefilledName,
      locationUnit: row.locationUnit,
      maxUses: row.maxUses,
      usedCount: row.usedCount,
      isActive: row.isActive,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      createdById: row.createdById,
      createdByName: row.createdByName ?? null,
      createdAt: row.createdAt.toISOString(),
      telegramDeepLink: buildTelegramDeepLink(row.code, botUsername),
    })),
    telegramReporters: reporterRows.map((row) => ({
      id: row.id,
      telegramUserId: row.telegramUserId,
      telegramChatId: row.telegramChatId,
      telegramUsername: row.telegramUsername,
      fullName: row.fullName,
      locationUnit: row.locationUnit,
      onboardingState: row.onboardingState,
      invitationId: row.invitationId,
      isActive: row.isActive,
      activatedAt: row.activatedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
    botUsername,
  }
}

export interface CreateInvitationOptions {
  createdById?: string | null
  createdByName?: string | null
  botUsername?: string
  now?: Date
}

export async function createInvitation(
  db: Database,
  rawInput: CreateInvitationInput,
  options?: CreateInvitationOptions,
): Promise<CreatedInvitationResult> {
  const parsedResult = createInvitationInputSchema.safeParse(rawInput)
  if (!parsedResult.success) {
    throw new InvitationServiceError(
      400,
      formatZodErrorMessage(parsedResult.error),
    )
  }

  const parsed = parsedResult.data
  const now = options?.now ?? new Date()
  const botUsername = options?.botUsername ?? getTelegramBotUsername()

  // Mode single_user wajib dipaksa maxUses = 1 agar tautan per karyawan tidak terpakai ulang
  const effectiveMaxUses =
    parsed.mode === 'single_user' ? 1 : (parsed.maxUses ?? null)
  const normalizedPrefilledName =
    parsed.mode === 'single_user' &&
    parsed.prefilledName &&
    parsed.prefilledName.trim().length > 0
      ? parsed.prefilledName.trim()
      : null
  const expiresAt =
    parsed.expiresInDays != null
      ? new Date(now.getTime() + parsed.expiresInDays * MS_PER_DAY)
      : null

  for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
    const code = generateInvitationCode()
    try {
      const [inserted] = await db
        .insert(invitations)
        .values({
          code,
          mode: parsed.mode,
          prefilledName: normalizedPrefilledName,
          locationUnit: parsed.locationUnit,
          maxUses: effectiveMaxUses,
          usedCount: 0,
          isActive: true,
          expiresAt,
          createdById: options?.createdById ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .returning()

      if (!inserted) {
        throw new Error('Gagal menyimpan undangan Telegram baru.')
      }

      const telegramDeepLink = buildTelegramDeepLink(inserted.code, botUsername)
      logger.info(
        {
          invitationId: inserted.id,
          mode: inserted.mode,
          maxUses: inserted.maxUses,
          createdById: options?.createdById ?? null,
        },
        'Telegram invitation created',
      )

      return {
        invitation: {
          id: inserted.id,
          code: inserted.code,
          mode: inserted.mode,
          prefilledName: inserted.prefilledName,
          locationUnit: inserted.locationUnit,
          maxUses: inserted.maxUses,
          usedCount: inserted.usedCount,
          isActive: inserted.isActive,
          expiresAt: inserted.expiresAt
            ? inserted.expiresAt.toISOString()
            : null,
          createdById: inserted.createdById,
          createdByName: options?.createdByName ?? null,
          createdAt: inserted.createdAt.toISOString(),
          telegramDeepLink,
        },
        telegramDeepLink,
      }
    } catch (error) {
      if (
        getPostgresErrorCode(error) === '23505' &&
        attempt < MAX_CODE_GENERATION_ATTEMPTS
      ) {
        continue
      }
      throw error
    }
  }

  throw new InvitationServiceError(
    409,
    'Gagal menghasilkan kode undangan unik. Silakan coba lagi.',
  )
}

export async function toggleInvitationActive(
  db: Database,
  invitationId: string,
  isActive: boolean,
): Promise<{ id: string; code: string; isActive: boolean }> {
  const parsedResult = toggleInvitationActiveInputSchema.safeParse({
    invitationId,
    isActive,
  })
  if (!parsedResult.success) {
    throw new InvitationServiceError(
      400,
      formatZodErrorMessage(parsedResult.error),
    )
  }

  const [updated] = await db
    .update(invitations)
    .set({
      isActive: parsedResult.data.isActive,
      updatedAt: new Date(),
    })
    .where(eq(invitations.id, parsedResult.data.invitationId))
    .returning({
      id: invitations.id,
      code: invitations.code,
      isActive: invitations.isActive,
    })

  if (!updated) {
    throw new InvitationServiceError(404, 'Kode undangan tidak ditemukan.')
  }

  logger.info(
    { invitationId: updated.id, isActive: updated.isActive },
    'Telegram invitation active status updated',
  )

  return updated
}

export async function toggleReporterActive(
  db: Database,
  reporterId: string,
  isActive: boolean,
): Promise<{ id: string; fullName: string; isActive: boolean }> {
  const parsedResult = toggleReporterActiveInputSchema.safeParse({
    reporterId,
    isActive,
  })
  if (!parsedResult.success) {
    throw new InvitationServiceError(
      400,
      formatZodErrorMessage(parsedResult.error),
    )
  }

  const [updated] = await db
    .update(telegramReporters)
    .set({
      isActive: parsedResult.data.isActive,
      updatedAt: new Date(),
    })
    .where(eq(telegramReporters.id, parsedResult.data.reporterId))
    .returning({
      id: telegramReporters.id,
      fullName: telegramReporters.fullName,
      isActive: telegramReporters.isActive,
    })

  if (!updated) {
    throw new InvitationServiceError(
      404,
      'Data pelapor Telegram tidak ditemukan.',
    )
  }

  logger.info(
    { reporterId: updated.id, isActive: updated.isActive },
    'Telegram reporter active status updated',
  )

  return updated
}
