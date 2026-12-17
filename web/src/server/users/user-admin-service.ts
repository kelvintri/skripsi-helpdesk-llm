import crypto from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { and, count, desc, eq, gt } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '#/db'
import { account, session, user } from '#/db/schema'
import { userRoleSchema, type UserRole } from '#/domain/ticket'
import { logger } from '#/lib/logger'

export class UserAdminError extends Error {
  readonly status: 400 | 404 | 409

  constructor(status: 400 | 404 | 409, message: string) {
    super(message)
    this.name = 'UserAdminError'
    this.status = status
  }
}

export const createWebUserInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(120, 'Nama lengkap maksimal 120 karakter.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Format alamat email tidak valid.')
    .max(160, 'Alamat email maksimal 160 karakter.'),
  password: z
    .string()
    .min(8, 'Kata sandi minimal 8 karakter.')
    .max(128, 'Kata sandi maksimal 128 karakter.'),
  role: userRoleSchema,
})

export type CreateWebUserInput = z.infer<typeof createWebUserInputSchema>

export const updateWebUserInputSchema = z
  .object({
    userId: z.string().trim().min(1, 'ID pengguna wajib diisi.'),
    name: z
      .string()
      .trim()
      .min(2, 'Nama lengkap minimal 2 karakter.')
      .max(120, 'Nama lengkap maksimal 120 karakter.')
      .optional(),
    role: userRoleSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.role !== undefined, {
    message: 'Minimal satu bidang (nama atau peran) harus diubah.',
  })

export type UpdateWebUserPayload = z.infer<typeof updateWebUserInputSchema>

export interface UpdateWebUserInput extends UpdateWebUserPayload {
  actorUserId: string
}

export const setWebUserActiveInputSchema = z.object({
  userId: z.string().trim().min(1, 'ID pengguna wajib diisi.'),
  isActive: z.boolean(),
})

export type SetWebUserActivePayload = z.infer<typeof setWebUserActiveInputSchema>

export interface SetWebUserActiveInput extends SetWebUserActivePayload {
  actorUserId: string
}

export interface WebUserListItem {
  id: string
  name: string
  email: string
  role: UserRole
  isActive: boolean
  createdAt: string
  activeSessionCount: number
}

export interface SetWebUserActiveResult {
  user: WebUserListItem
  revokedSessionCount: number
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
  return error.issues[0]?.message ?? 'Data masukan pengguna tidak valid.'
}

/**
 * Menjaga agar sistem selalu memiliki minimal satu Kabag / Manager IT aktif
 * sehingga dasbor manajemen pengguna tidak pernah terkunci permanen.
 */
export function assertActiveManagerRemains(params: {
  targetCurrentRole: UserRole
  targetCurrentIsActive: boolean
  nextRole: UserRole
  nextIsActive: boolean
  activeManagerCount: number
}): void {
  const wasActiveManager =
    params.targetCurrentRole === 'manager_it' && params.targetCurrentIsActive
  const remainsActiveManager =
    params.nextRole === 'manager_it' && params.nextIsActive

  if (wasActiveManager && !remainsActiveManager && params.activeManagerCount <= 1) {
    throw new UserAdminError(
      400,
      'Tidak dapat mengubah peran atau menonaktifkan Kabag / Manager IT terakhir yang masih aktif.',
    )
  }
}

export async function listWebUsers(
  db: Database,
  now: Date = new Date(),
): Promise<WebUserListItem[]> {
  const [userRows, sessionCounts] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(desc(user.createdAt)),
    db
      .select({
        userId: session.userId,
        total: count(session.id),
      })
      .from(session)
      .where(gt(session.expiresAt, now))
      .groupBy(session.userId),
  ])

  const countByUserId = new Map<string, number>()
  for (const row of sessionCounts) {
    countByUserId.set(row.userId, Number(row.total))
  }

  return userRows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    activeSessionCount: countByUserId.get(row.id) ?? 0,
  }))
}

export async function createWebUser(
  db: Database,
  rawInput: CreateWebUserInput,
): Promise<WebUserListItem> {
  const parsedResult = createWebUserInputSchema.safeParse(rawInput)
  if (!parsedResult.success) {
    throw new UserAdminError(400, formatZodErrorMessage(parsedResult.error))
  }

  const parsed = parsedResult.data

  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, parsed.email))
    .limit(1)

  if (existing) {
    throw new UserAdminError(
      409,
      'Email tersebut sudah terdaftar pada akun lain.',
    )
  }

  const userId = crypto.randomUUID()
  const passwordHash = await hashPassword(parsed.password)
  const now = new Date()

  try {
    const created = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(user)
        .values({
          id: userId,
          name: parsed.name,
          email: parsed.email,
          emailVerified: true,
          role: parsed.role,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .returning({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          createdAt: user.createdAt,
        })

      if (!insertedUser) {
        throw new Error('Gagal menyimpan akun pengguna baru.')
      }

      // Struktur akun kredensial harus persis sama dengan skema Better Auth & seed.ts
      await tx.insert(account).values({
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      })

      return insertedUser
    })

    logger.info(
      { userId: created.id, role: created.role },
      'Web user account created',
    )

    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
      activeSessionCount: 0,
    }
  } catch (error) {
    if (getPostgresErrorCode(error) === '23505') {
      throw new UserAdminError(
        409,
        'Email tersebut sudah terdaftar pada akun lain.',
      )
    }
    throw error
  }
}

export async function updateWebUser(
  db: Database,
  rawInput: UpdateWebUserInput,
): Promise<WebUserListItem> {
  const parsedResult = updateWebUserInputSchema.safeParse({
    userId: rawInput.userId,
    name: rawInput.name,
    role: rawInput.role,
  })
  if (!parsedResult.success) {
    throw new UserAdminError(400, formatZodErrorMessage(parsedResult.error))
  }

  const parsed = parsedResult.data
  const now = new Date()

  const result = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.id, parsed.userId))
      .limit(1)

    if (!target) {
      throw new UserAdminError(404, 'Akun pengguna tidak ditemukan.')
    }

    const nextRole = parsed.role ?? target.role
    const nextName = parsed.name ?? target.name

    if (target.role === 'manager_it' && nextRole !== 'manager_it') {
      const [managerCountRow] = await tx
        .select({ total: count(user.id) })
        .from(user)
        .where(and(eq(user.role, 'manager_it'), eq(user.isActive, true)))

      assertActiveManagerRemains({
        targetCurrentRole: target.role,
        targetCurrentIsActive: target.isActive,
        nextRole,
        nextIsActive: target.isActive,
        activeManagerCount: Number(managerCountRow?.total ?? 0),
      })
    }

    const [updated] = await tx
      .update(user)
      .set({
        name: nextName,
        role: nextRole,
        updatedAt: now,
      })
      .where(eq(user.id, target.id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      })

    if (!updated) {
      throw new UserAdminError(404, 'Akun pengguna tidak ditemukan.')
    }

    const [activeSessionRow] = await tx
      .select({ total: count(session.id) })
      .from(session)
      .where(and(eq(session.userId, updated.id), gt(session.expiresAt, now)))

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      activeSessionCount: Number(activeSessionRow?.total ?? 0),
    }
  })

  logger.info(
    {
      userId: result.id,
      actorUserId: rawInput.actorUserId,
      role: result.role,
    },
    'Web user account updated',
  )

  return result
}

export async function setWebUserActive(
  db: Database,
  rawInput: SetWebUserActiveInput,
): Promise<SetWebUserActiveResult> {
  const parsedResult = setWebUserActiveInputSchema.safeParse({
    userId: rawInput.userId,
    isActive: rawInput.isActive,
  })
  if (!parsedResult.success) {
    throw new UserAdminError(400, formatZodErrorMessage(parsedResult.error))
  }

  const parsed = parsedResult.data

  if (!parsed.isActive && parsed.userId === rawInput.actorUserId) {
    throw new UserAdminError(
      400,
      'Anda tidak dapat menonaktifkan akun Anda sendiri.',
    )
  }

  const now = new Date()

  const outcome = await db.transaction(async (tx) => {
    const [target] = await tx
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(eq(user.id, parsed.userId))
      .limit(1)

    if (!target) {
      throw new UserAdminError(404, 'Akun pengguna tidak ditemukan.')
    }

    if (!parsed.isActive && target.role === 'manager_it' && target.isActive) {
      const [managerCountRow] = await tx
        .select({ total: count(user.id) })
        .from(user)
        .where(and(eq(user.role, 'manager_it'), eq(user.isActive, true)))

      assertActiveManagerRemains({
        targetCurrentRole: target.role,
        targetCurrentIsActive: target.isActive,
        nextRole: target.role,
        nextIsActive: false,
        activeManagerCount: Number(managerCountRow?.total ?? 0),
      })
    }

    const [updated] = await tx
      .update(user)
      .set({
        isActive: parsed.isActive,
        updatedAt: now,
      })
      .where(eq(user.id, target.id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      })

    if (!updated) {
      throw new UserAdminError(404, 'Akun pengguna tidak ditemukan.')
    }

    let revokedSessionCount = 0
    if (!parsed.isActive) {
      // BB-11: cabut seluruh sesi aktif secara atomik dalam transaksi yang sama saat menonaktifkan akun
      const deletedSessions = await tx
        .delete(session)
        .where(eq(session.userId, updated.id))
        .returning({ id: session.id })
      revokedSessionCount = deletedSessions.length
    }

    let activeSessionCount = 0
    if (parsed.isActive) {
      const [activeSessionRow] = await tx
        .select({ total: count(session.id) })
        .from(session)
        .where(and(eq(session.userId, updated.id), gt(session.expiresAt, now)))
      activeSessionCount = Number(activeSessionRow?.total ?? 0)
    }

    return {
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        isActive: updated.isActive,
        createdAt: updated.createdAt.toISOString(),
        activeSessionCount,
      },
      revokedSessionCount,
    }
  })

  logger.info(
    {
      userId: outcome.user.id,
      actorUserId: rawInput.actorUserId,
      isActive: outcome.user.isActive,
      revokedSessionCount: outcome.revokedSessionCount,
    },
    'Web user active status updated',
  )

  return outcome
}
