import crypto from 'node:crypto'
import { config } from 'dotenv'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Muat web/.env sebelum mengimpor modul DB dan Better Auth agar Pool memakai DATABASE_URL lokal
config({ path: ['.env.local', '.env'] })

import type { Database } from '#/db'
import {
  account,
  invitations,
  session,
  telegramReporters,
  user,
} from '#/db/schema'
import {
  InvitationServiceError,
  createInvitation,
  listInvitationsAndReporters,
  toggleInvitationActive,
  toggleReporterActive,
} from '#/server/invitations/invitation-admin-service'
import {
  UserAdminError,
  assertActiveManagerRemains,
  createWebUser,
  listWebUsers,
  setWebUserActive,
  updateWebUser,
} from '#/server/users/user-admin-service'

type AuthModule = typeof import('#/lib/auth')
type AuthGuardModule = typeof import('#/server/auth-guard')
type DbModule = typeof import('#/db')

function extractCookieHeader(response: Response): string {
  const rawCookies = response.headers.getSetCookie()
  if (rawCookies.length > 0) {
    return rawCookies.map((item) => item.split(';')[0]).join('; ')
  }
  const singleHeader = response.headers.get('set-cookie')
  if (!singleHeader) {
    return ''
  }
  return singleHeader.split(';')[0] ?? ''
}

describe('Manajemen Pengguna Web (BB-11, BB-12) & Undangan Telegram (PostgreSQL lokal)', () => {
  const runSuffix = crypto.randomBytes(4).toString('hex')
  const testPassword = 'TestPassword123!'

  let db: Database
  let closeDb: DbModule['closeDb']
  let auth: AuthModule['auth']
  let getSessionUser: AuthGuardModule['getSessionUser']
  let requireAuthenticatedUser: AuthGuardModule['requireAuthenticatedUser']
  let requireManagerUser: AuthGuardModule['requireManagerUser']
  let HttpAuthError: AuthGuardModule['HttpAuthError']

  const createdUserIds: string[] = []
  const createdInvitationIds: string[] = []
  const createdReporterIds: string[] = []

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error(
        'DATABASE_URL tidak ditemukan di lingkungan uji (pastikan web/.env terkonfigurasi).',
      )
    }

    const [dbMod, authMod, guardMod] = await Promise.all([
      import('#/db'),
      import('#/lib/auth'),
      import('#/server/auth-guard'),
    ])

    db = dbMod.db
    closeDb = dbMod.closeDb
    auth = authMod.auth
    getSessionUser = guardMod.getSessionUser
    requireAuthenticatedUser = guardMod.requireAuthenticatedUser
    requireManagerUser = guardMod.requireManagerUser
    HttpAuthError = guardMod.HttpAuthError

    await dbMod.pool.query('SELECT 1')
  })

  afterAll(async () => {
    if (!db) return

    // Bersihkan hanya baris data milik uji ini sesuai urutan relasi foreign key
    if (createdReporterIds.length > 0) {
      await db
        .delete(telegramReporters)
        .where(inArray(telegramReporters.id, createdReporterIds))
    }

    if (createdInvitationIds.length > 0) {
      await db
        .delete(invitations)
        .where(inArray(invitations.id, createdInvitationIds))
    }

    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
    }

    if (closeDb) {
      await closeDb()
    }
  })

  describe('BB-11: Siklus hidup akun web & pencabutan sesi atomik', () => {
    it('membuat user + akun kredensial Better Auth, menolak email duplikat, memperbarui nama/peran, dan mencabut seluruh sesi saat dinonaktifkan', async () => {
      const managerEmail = `mgr-bb11-${runSuffix}@ptxyz.test`
      const staffEmail = `staff-bb11-${runSuffix}@ptxyz.test`

      const managerUser = await createWebUser(db, {
        name: 'Manager Uji BB11',
        email: managerEmail.toUpperCase(),
        password: testPassword,
        role: 'manager_it',
      })
      createdUserIds.push(managerUser.id)
      expect(managerUser.email).toBe(managerEmail)
      expect(managerUser.role).toBe('manager_it')
      expect(managerUser.isActive).toBe(true)

      const staffUser = await createWebUser(db, {
        name: 'Staf Uji BB11',
        email: staffEmail,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(staffUser.id)

      // Verifikasi akun kredensial Better Auth tersimpan selaras dengan seed.ts
      const [credentialAccount] = await db
        .select()
        .from(account)
        .where(eq(account.userId, staffUser.id))
        .limit(1)
      expect(credentialAccount).toBeDefined()
      expect(credentialAccount.providerId).toBe('credential')
      expect(credentialAccount.accountId).toBe(staffUser.id)
      expect(credentialAccount.password).toBeTruthy()
      expect(credentialAccount.password).not.toBe(testPassword)

      // Tolak email duplikat dengan status 409
      await expect(
        createWebUser(db, {
          name: 'Duplikat',
          email: staffEmail,
          password: testPassword,
          role: 'it_support',
        }),
      ).rejects.toMatchObject({
        name: 'UserAdminError',
        status: 409,
      })

      // Perbarui nama & peran pengguna uji
      const promoted = await updateWebUser(db, {
        userId: staffUser.id,
        actorUserId: managerUser.id,
        name: 'Staf Uji BB11 Diperbarui',
        role: 'manager_it',
      })
      expect(promoted.name).toBe('Staf Uji BB11 Diperbarui')
      expect(promoted.role).toBe('manager_it')

      const demoted = await updateWebUser(db, {
        userId: staffUser.id,
        actorUserId: managerUser.id,
        role: 'it_support',
      })
      expect(demoted.role).toBe('it_support')

      // Masuk nyata via Better Auth untuk membentuk baris sesi pada PostgreSQL
      const signInResponse = await auth.api.signInEmail({
        body: {
          email: staffEmail,
          password: testPassword,
        },
        asResponse: true,
      })
      expect(signInResponse.status).toBe(200)
      const staffCookie = extractCookieHeader(signInResponse)
      expect(staffCookie.length).toBeGreaterThan(0)

      const staffHeaders = new Headers({ cookie: staffCookie })
      const sessionBeforeDeactivate = await getSessionUser(staffHeaders)
      expect(sessionBeforeDeactivate?.id).toBe(staffUser.id)
      expect(sessionBeforeDeactivate?.role).toBe('it_support')

      const sessionsBefore = await db
        .select({ id: session.id })
        .from(session)
        .where(eq(session.userId, staffUser.id))
      expect(sessionsBefore.length).toBeGreaterThanOrEqual(1)

      const listedBefore = await listWebUsers(db)
      const listedStaff = listedBefore.find((item) => item.id === staffUser.id)
      expect(listedStaff?.activeSessionCount).toBeGreaterThanOrEqual(1)

      // Manajer dilarang menonaktifkan akunnya sendiri
      await expect(
        setWebUserActive(db, {
          userId: managerUser.id,
          actorUserId: managerUser.id,
          isActive: false,
        }),
      ).rejects.toBeInstanceOf(UserAdminError)

      // BB-11: nonaktifkan staf -> user.isActive = false DAN seluruh sesi pada tabel session terhapus atomik
      const deactivated = await setWebUserActive(db, {
        userId: staffUser.id,
        actorUserId: managerUser.id,
        isActive: false,
      })
      expect(deactivated.user.isActive).toBe(false)
      expect(deactivated.revokedSessionCount).toBeGreaterThanOrEqual(1)

      const [dbStaffAfter] = await db
        .select({ isActive: user.isActive })
        .from(user)
        .where(eq(user.id, staffUser.id))
        .limit(1)
      expect(dbStaffAfter.isActive).toBe(false)

      const sessionsAfter = await db
        .select({ id: session.id })
        .from(session)
        .where(eq(session.userId, staffUser.id))
      expect(sessionsAfter).toHaveLength(0)

      // Sesi cookie lama langsung tidak berlaku pada guard server
      expect(await getSessionUser(staffHeaders)).toBeNull()
      await expect(
        requireAuthenticatedUser(staffHeaders),
      ).rejects.toMatchObject({
        name: 'HttpAuthError',
        status: 401,
      })
    })

    it('menolak penurunan peran atau penonaktifan Kabag / Manager IT terakhir yang masih aktif', () => {
      expect(() =>
        assertActiveManagerRemains({
          targetCurrentRole: 'manager_it',
          targetCurrentIsActive: true,
          nextRole: 'it_support',
          nextIsActive: true,
          activeManagerCount: 1,
        }),
      ).toThrow(UserAdminError)

      expect(() =>
        assertActiveManagerRemains({
          targetCurrentRole: 'manager_it',
          targetCurrentIsActive: true,
          nextRole: 'it_support',
          nextIsActive: true,
          activeManagerCount: 2,
        }),
      ).not.toThrow()
    })
  })

  describe('BB-12: Otorisasi peran Manager IT (403) & penolakan login akun nonaktif', () => {
    it('mengembalikan HttpAuthError 403 ketika IT Support memanggil guard Manager IT dan menolak login akun nonaktif', async () => {
      const managerEmail = `mgr-bb12-${runSuffix}@ptxyz.test`
      const supportEmail = `sup-bb12-${runSuffix}@ptxyz.test`

      const managerUser = await createWebUser(db, {
        name: 'Manager Uji BB12',
        email: managerEmail,
        password: testPassword,
        role: 'manager_it',
      })
      createdUserIds.push(managerUser.id)

      const supportUser = await createWebUser(db, {
        name: 'Support Uji BB12',
        email: supportEmail,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(supportUser.id)

      const managerSignIn = await auth.api.signInEmail({
        body: { email: managerEmail, password: testPassword },
        asResponse: true,
      })
      const managerHeaders = new Headers({
        cookie: extractCookieHeader(managerSignIn),
      })
      const verifiedManager = await requireManagerUser(managerHeaders)
      expect(verifiedManager.id).toBe(managerUser.id)
      expect(verifiedManager.role).toBe('manager_it')

      const supportSignIn = await auth.api.signInEmail({
        body: { email: supportEmail, password: testPassword },
        asResponse: true,
      })
      const supportHeaders = new Headers({
        cookie: extractCookieHeader(supportSignIn),
      })

      // BB-12: peran it_support wajib ditolak dengan status HTTP 403
      let caughtError: unknown = null
      try {
        await requireManagerUser(supportHeaders)
      } catch (error) {
        caughtError = error
      }
      expect(caughtError).toBeInstanceOf(HttpAuthError)
      expect((caughtError as InstanceType<typeof HttpAuthError>).status).toBe(
        403,
      )

      // Nonaktifkan akun support lalu pastikan signInEmail ditolak oleh databaseHooks.session.create.before
      await setWebUserActive(db, {
        userId: supportUser.id,
        actorUserId: managerUser.id,
        isActive: false,
      })

      const rejectedLoginResponse = await auth.api.signInEmail({
        body: { email: supportEmail, password: testPassword },
        asResponse: true,
      })
      expect(rejectedLoginResponse.ok).toBe(false)
      expect(rejectedLoginResponse.status).toBe(403)
      expect(await getSessionUser(supportHeaders)).toBeNull()

      // Pengaktifan ulang mengizinkan login kembali
      await setWebUserActive(db, {
        userId: supportUser.id,
        actorUserId: managerUser.id,
        isActive: true,
      })
      const reactivatedSignIn = await auth.api.signInEmail({
        body: { email: supportEmail, password: testPassword },
        asResponse: true,
      })
      expect(reactivatedSignIn.status).toBe(200)
    })
  })

  describe('Manajemen Undangan Telegram & Pelapor (invitation-admin-service)', () => {
    it('memaksa maxUses=1 untuk single_user, mendukung kode pakai-ulang location_shared, serta toggle status undangan dan pelapor', async () => {
      const creatorEmail = `inv-creator-${runSuffix}@ptxyz.test`
      const creator = await createWebUser(db, {
        name: 'Pembuat Undangan Uji',
        email: creatorEmail,
        password: testPassword,
        role: 'it_support',
      })
      createdUserIds.push(creator.id)

      // 1) single_user wajib memaksa maxUses = 1 walau caller mengirim angka lebih besar
      const singleResult = await createInvitation(
        db,
        {
          mode: 'single_user',
          locationUnit: 'Head Office — Finance',
          prefilledName: 'Made Aditya',
          maxUses: 25,
          expiresInDays: 7,
        },
        {
          createdById: creator.id,
          createdByName: creator.name,
          botUsername: 'ptxyz_helpdesk_bot',
        },
      )
      createdInvitationIds.push(singleResult.invitation.id)

      expect(singleResult.invitation.code).toMatch(/^INV-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
      expect(singleResult.invitation.code.length).toBeLessThanOrEqual(16)
      expect(singleResult.invitation.mode).toBe('single_user')
      expect(singleResult.invitation.maxUses).toBe(1)
      expect(singleResult.invitation.prefilledName).toBe('Made Aditya')
      expect(singleResult.invitation.expiresAt).not.toBeNull()
      expect(singleResult.telegramDeepLink).toBe(
        `https://t.me/ptxyz_helpdesk_bot?start=${singleResult.invitation.code}`,
      )

      // 2) location_shared mendukung kuota tak terbatas (null) & fallback deep link bila botUsername kosong
      const sharedResult = await createInvitation(
        db,
        {
          mode: 'location_shared',
          locationUnit: 'Site Proyek Denpasar',
          prefilledName: 'Abaikan Untuk Shared',
          maxUses: null,
        },
        {
          createdById: creator.id,
          createdByName: creator.name,
          botUsername: '',
        },
      )
      createdInvitationIds.push(sharedResult.invitation.id)

      expect(sharedResult.invitation.mode).toBe('location_shared')
      expect(sharedResult.invitation.maxUses).toBeNull()
      expect(sharedResult.invitation.prefilledName).toBeNull()
      expect(sharedResult.telegramDeepLink).toBe(
        `/start ${sharedResult.invitation.code}`,
      )

      // Toggle nonaktif & aktifkan kembali undangan
      const revoked = await toggleInvitationActive(
        db,
        sharedResult.invitation.id,
        false,
      )
      expect(revoked.isActive).toBe(false)

      const reactivated = await toggleInvitationActive(
        db,
        sharedResult.invitation.id,
        true,
      )
      expect(reactivated.isActive).toBe(true)

      // Validasi input kosong ditolak bersih
      await expect(
        createInvitation(db, {
          mode: 'single_user',
          locationUnit: '   ',
        }),
      ).rejects.toBeInstanceOf(InvitationServiceError)

      // Uji toggle pelapor Telegram terdaftar
      const uniqueTgId = String(980_000_000 + crypto.randomInt(1, 9_999_999))
      const [testReporter] = await db
        .insert(telegramReporters)
        .values({
          telegramUserId: uniqueTgId,
          telegramChatId: uniqueTgId,
          telegramUsername: `pelapor_${runSuffix}`,
          fullName: 'Pelapor Uji Integrasi',
          locationUnit: 'Site Proyek Denpasar',
          onboardingState: 'active',
          invitationId: sharedResult.invitation.id,
          isActive: true,
        })
        .returning()
      createdReporterIds.push(testReporter.id)

      const deactivatedReporter = await toggleReporterActive(
        db,
        testReporter.id,
        false,
      )
      expect(deactivatedReporter.isActive).toBe(false)

      const listed = await listInvitationsAndReporters(db, {
        botUsername: 'ptxyz_helpdesk_bot',
      })
      expect(listed.botUsername).toBe('ptxyz_helpdesk_bot')

      const listedShared = listed.invitations.find(
        (item) => item.id === sharedResult.invitation.id,
      )
      expect(listedShared).toBeDefined()
      expect(listedShared?.createdByName).toBe('Pembuat Undangan Uji')
      expect(listedShared?.telegramDeepLink).toBe(
        `https://t.me/ptxyz_helpdesk_bot?start=${sharedResult.invitation.code}`,
      )

      const listedReporter = listed.telegramReporters.find(
        (item) => item.id === testReporter.id,
      )
      expect(listedReporter).toBeDefined()
      expect(listedReporter?.isActive).toBe(false)
    })
  })
})
