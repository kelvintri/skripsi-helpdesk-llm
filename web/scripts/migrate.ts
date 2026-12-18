import path from 'node:path'
import { config } from 'dotenv'
import { migrate } from 'drizzle-orm/node-postgres/migrator'

config({ path: ['.env.local', '.env'] })

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum diatur untuk menjalankan migrasi Drizzle.')
  }

  const { db, closeDb } = await import('../src/db/index')
  const migrationsFolder = path.resolve(process.cwd(), 'drizzle')

  try {
    console.log(`[migrate] Menerapkan migrasi dari ${migrationsFolder}...`)
    await migrate(db, { migrationsFolder })
    console.log('[migrate] Migrasi basis data selesai.')
  } finally {
    await closeDb()
  }
}

main().catch((err) => {
  console.error('[migrate] Gagal:', err instanceof Error ? err.message : err)
  process.exit(1)
})
