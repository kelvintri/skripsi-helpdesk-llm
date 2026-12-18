import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { eq } from 'drizzle-orm'

import { db } from '#/db'
import * as schema from '#/db/schema'

const appBaseUrl = process.env.BETTER_AUTH_URL?.trim()

export const auth = betterAuth({
  baseURL: appBaseUrl || undefined,
  trustedOrigins: appBaseUrl ? [appBaseUrl] : undefined,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Tidak ada registrasi publik; akun web dibuat oleh Kabag/Manager IT atau seed awal
    disableSignUp: true,
    minPasswordLength: 8,
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: true,
        defaultValue: 'it_support',
        input: false,
      },
      isActive: {
        type: 'boolean',
        required: true,
        defaultValue: true,
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (sessionData) => {
          const [foundUser] = await db
            .select({ isActive: schema.user.isActive })
            .from(schema.user)
            .where(eq(schema.user.id, sessionData.userId))
            .limit(1)

          if (!foundUser || !foundUser.isActive) {
            throw new APIError('FORBIDDEN', {
              message:
                'Akun Anda tidak aktif atau telah dinonaktifkan oleh Manager IT.',
            })
          }
          return { data: sessionData }
        },
      },
    },
  },
  plugins: [
    // Wajib ditempatkan sebagai plugin terakhir untuk TanStack Start
    tanstackStartCookies(),
  ],
})

export type AuthSession = typeof auth.$Infer.Session
