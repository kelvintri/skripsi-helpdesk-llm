import { and, eq, isNull, lt, or, sql } from 'drizzle-orm'

import type { Database } from '#/db'
import { invitations, telegramReporters } from '#/db/schema'
import type { InvitationMode, ReporterOnboardingState } from '#/domain/ticket'

export type TelegramReporterRecord = typeof telegramReporters.$inferSelect

export interface ActivateReporterInput {
  code: string
  telegramUserId: string
  telegramChatId: string
  telegramUsername?: string | null
  firstName?: string
  lastName?: string
  now?: Date
}

export type InvitationActivationResult =
  | {
      status: 'activated'
      reporter: TelegramReporterRecord
      mode: InvitationMode
    }
  | {
      status: 'awaiting_name'
      reporter: TelegramReporterRecord
      mode: InvitationMode | null
    }
  | {
      status: 'already_active'
      reporter: TelegramReporterRecord
    }
  | {
      status: 'reporter_inactive'
      reporter: TelegramReporterRecord
    }
  | { status: 'invalid_code' }
  | { status: 'inactive' }
  | { status: 'expired' }
  | { status: 'exhausted' }

export type CompleteOnboardingNameResult =
  | { ok: true; reporter: TelegramReporterRecord }
  | { ok: false; reason: 'invalid_name' | 'not_found' }

const MIN_FULL_NAME_LENGTH = 2
const MAX_FULL_NAME_LENGTH = 120

function buildTemporaryTelegramName(input: ActivateReporterInput): string {
  const combined = [input.firstName?.trim(), input.lastName?.trim()]
    .filter((part): part is string => Boolean(part))
    .join(' ')
  if (combined.length > 0) {
    return combined.slice(0, MAX_FULL_NAME_LENGTH)
  }
  const username = input.telegramUsername?.trim()
  if (username) {
    return username.slice(0, MAX_FULL_NAME_LENGTH)
  }
  return 'Pelapor Telegram'
}

/**
 * Memvalidasi kode undangan secara atomik dan mengaktifkan pelapor karyawan Telegram.
 * Menggunakan pembaruan bersyarat dalam transaksi agar kuota maxUses tidak terlampaui saat konkurensi.
 */
export async function activateReporterWithInvitation(
  db: Database,
  input: ActivateReporterInput,
): Promise<InvitationActivationResult> {
  const normalizedCode = input.code.trim()
  const now = input.now ?? new Date()

  if (!normalizedCode) {
    return { status: 'invalid_code' }
  }

  return db.transaction(async (tx) => {
    const [existingReporter] = await tx
      .select()
      .from(telegramReporters)
      .where(eq(telegramReporters.telegramUserId, input.telegramUserId))
      .limit(1)

    if (existingReporter) {
      // Akun yang sengaja dinonaktifkan oleh Manager IT tidak boleh aktif kembali secara mandiri lewat tautan berbagi
      if (!existingReporter.isActive) {
        return { status: 'reporter_inactive', reporter: existingReporter }
      }

      const [syncedReporter] = await tx
        .update(telegramReporters)
        .set({
          telegramChatId: input.telegramChatId,
          telegramUsername:
            input.telegramUsername ?? existingReporter.telegramUsername,
          updatedAt: now,
        })
        .where(eq(telegramReporters.id, existingReporter.id))
        .returning()

      const reporter = syncedReporter ?? existingReporter
      if (reporter.onboardingState === 'awaiting_name') {
        return { status: 'awaiting_name', reporter, mode: null }
      }
      return { status: 'already_active', reporter }
    }

    const [invite] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.code, normalizedCode))
      .limit(1)

    if (!invite) {
      return { status: 'invalid_code' }
    }
    if (!invite.isActive) {
      return { status: 'inactive' }
    }
    if (invite.expiresAt !== null && invite.expiresAt.getTime() <= now.getTime()) {
      return { status: 'expired' }
    }
    if (invite.maxUses !== null && invite.usedCount >= invite.maxUses) {
      return { status: 'exhausted' }
    }

    const [updatedInvite] = await tx
      .update(invitations)
      .set({
        usedCount: sql`${invitations.usedCount} + 1`,
        isActive: sql`CASE WHEN ${invitations.maxUses} IS NOT NULL AND ${invitations.usedCount} + 1 >= ${invitations.maxUses} THEN false ELSE ${invitations.isActive} END`,
        updatedAt: now,
      })
      .where(
        and(
          eq(invitations.id, invite.id),
          eq(invitations.isActive, true),
          or(
            isNull(invitations.maxUses),
            lt(invitations.usedCount, invitations.maxUses),
          ),
        ),
      )
      .returning()

    if (!updatedInvite) {
      return { status: 'exhausted' }
    }

    const trimmedPrefilledName = invite.prefilledName?.trim() ?? ''
    const isDirectActive =
      invite.mode === 'single_user' && trimmedPrefilledName.length > 0

    const onboardingState: ReporterOnboardingState = isDirectActive
      ? 'active'
      : 'awaiting_name'
    const fullName = isDirectActive
      ? trimmedPrefilledName
      : buildTemporaryTelegramName(input)

    const [createdReporter] = await tx
      .insert(telegramReporters)
      .values({
        telegramUserId: input.telegramUserId,
        telegramChatId: input.telegramChatId,
        telegramUsername: input.telegramUsername ?? null,
        fullName,
        locationUnit: invite.locationUnit,
        onboardingState,
        invitationId: invite.id,
        isActive: true,
        activatedAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .returning()

    if (!createdReporter) {
      throw new Error('Gagal menyimpan data pelapor Telegram baru')
    }

    if (onboardingState === 'active') {
      return {
        status: 'activated',
        reporter: createdReporter,
        mode: invite.mode,
      }
    }

    return {
      status: 'awaiting_name',
      reporter: createdReporter,
      mode: invite.mode,
    }
  })
}

export async function completeReporterOnboardingName(
  db: Database,
  reporterId: string,
  rawName: string,
  now: Date = new Date(),
): Promise<CompleteOnboardingNameResult> {
  const trimmedName = rawName.replace(/\s+/g, ' ').trim()
  if (
    trimmedName.length < MIN_FULL_NAME_LENGTH ||
    trimmedName.length > MAX_FULL_NAME_LENGTH ||
    trimmedName.startsWith('/')
  ) {
    return { ok: false, reason: 'invalid_name' }
  }

  const [updated] = await db
    .update(telegramReporters)
    .set({
      fullName: trimmedName,
      onboardingState: 'active',
      updatedAt: now,
    })
    .where(eq(telegramReporters.id, reporterId))
    .returning()

  if (!updated) {
    return { ok: false, reason: 'not_found' }
  }

  return { ok: true, reporter: updated }
}
