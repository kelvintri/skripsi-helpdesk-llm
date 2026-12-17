import { eq } from 'drizzle-orm'

import { db } from '#/db'
import { user } from '#/db/schema'
import { userRoleSchema, type UserRole } from '#/domain/ticket'
import { auth } from '#/lib/auth'

export interface AuthenticatedUser {
  id: string
  name: string
  email: string
  role: UserRole
  isActive: true
}

export class HttpAuthError extends Error {
  readonly status: 401 | 403

  constructor(status: 401 | 403, message: string) {
    super(message)
    this.name = 'HttpAuthError'
    this.status = status
  }
}

/**
 * Memverifikasi sesi Better Auth sekaligus memeriksa status isActive terbaru di basis data
 * agar penonaktifan akun langsung memblokir permintaan tanpa menunggu kedaluwarsa cookie.
 */
export async function getSessionUser(
  headers: Headers,
): Promise<AuthenticatedUser | null> {
  const sessionResult = await auth.api.getSession({ headers })
  if (!sessionResult?.user) {
    return null
  }

  const [dbUser] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    })
    .from(user)
    .where(eq(user.id, sessionResult.user.id))
    .limit(1)

  if (!dbUser || !dbUser.isActive) {
    return null
  }

  const role = userRoleSchema.parse(dbUser.role)
  return {
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    role,
    isActive: true,
  }
}

export async function requireAuthenticatedUser(
  headers: Headers,
): Promise<AuthenticatedUser> {
  const found = await getSessionUser(headers)
  if (!found) {
    throw new HttpAuthError(
      401,
      'Sesi tidak valid atau akun telah dinonaktifkan. Silakan masuk kembali.',
    )
  }
  return found
}

export async function requireManagerUser(
  headers: Headers,
): Promise<AuthenticatedUser> {
  const found = await requireAuthenticatedUser(headers)
  if (found.role !== 'manager_it') {
    throw new HttpAuthError(
      403,
      'Akses ditolak. Fitur ini hanya tersedia untuk Kabag / Manager IT.',
    )
  }
  return found
}
