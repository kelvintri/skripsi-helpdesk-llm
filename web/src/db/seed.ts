import crypto from 'node:crypto'
import { config } from 'dotenv'
import { hashPassword } from 'better-auth/crypto'
import { eq } from 'drizzle-orm'

// Muat .env.local lalu .env sebelum menginisialisasi koneksi DB
config({ path: ['.env.local', '.env'] })

import type { UserRole } from '../domain/ticket'
import { computeItilPriority } from '../domain/triage'

interface SeedAccountSpec {
  email: string
  name: string
  password: string
  role: UserRole
}

function getSeedAccounts(): SeedAccountSpec[] {
  return [
    {
      email: process.env.SEED_MANAGER_EMAIL || 'manager.it@ptxyz.local',
      name: process.env.SEED_MANAGER_NAME || 'Kabag / Manager IT',
      password: process.env.SEED_MANAGER_PASSWORD || 'ChangeMe123!',
      role: 'manager_it',
    },
    {
      email: process.env.SEED_IT1_EMAIL || 'it.support1@ptxyz.local',
      name: process.env.SEED_IT1_NAME || 'Staf IT Support 1',
      password: process.env.SEED_IT1_PASSWORD || 'ChangeMe123!',
      role: 'it_support',
    },
    {
      email: process.env.SEED_IT2_EMAIL || 'it.support2@ptxyz.local',
      name: process.env.SEED_IT2_NAME || 'Staf IT Support 2',
      password: process.env.SEED_IT2_PASSWORD || 'ChangeMe123!',
      role: 'it_support',
    },
  ]
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL belum diatur. Salin web/.env.example ke web/.env dan isi kredensial PostgreSQL lokal.',
    )
  }

  const withDemo = process.argv.includes('--demo')

  // Dynamic import agar Pool membaca DATABASE_URL setelah dotenv.config()
  const { db, closeDb } = await import('./index')
  const {
    account,
    invitations,
    telegramReporters,
    tickets,
    triageSessions,
    triageSnapshots,
    user,
  } = await import('./schema')
  const { nextTicketCode } = await import('./ticket-sequence')

  try {
    console.log('=== Seed Akun Awal PT XYZ (Better Auth) ===')
    const seededUserIds: Record<string, string> = {}

    for (const spec of getSeedAccounts()) {
      const normalizedEmail = spec.email.trim().toLowerCase()
      const [existing] = await db
        .select({ id: user.id, role: user.role })
        .from(user)
        .where(eq(user.email, normalizedEmail))
        .limit(1)

      if (existing) {
        seededUserIds[spec.role + ':' + normalizedEmail] = existing.id
        console.log(`  [SKIP] ${normalizedEmail} (${existing.role}) sudah ada`)
        continue
      }

      const userId = crypto.randomUUID()
      const passwordHash = await hashPassword(spec.password)

      await db.transaction(async (tx) => {
        await tx.insert(user).values({
          id: userId,
          name: spec.name,
          email: normalizedEmail,
          emailVerified: true,
          role: spec.role,
          isActive: true,
        })
        await tx.insert(account).values({
          id: crypto.randomUUID(),
          accountId: userId,
          providerId: 'credential',
          userId,
          password: passwordHash,
        })
      })

      seededUserIds[spec.role + ':' + normalizedEmail] = userId
      console.log(`  [OK]   ${normalizedEmail} (${spec.role}) berhasil dibuat`)
    }

    if (!withDemo) {
      console.log(
        '\nSeed akun selesai tanpa tiket dummy (tambahkan `-- --demo` bila ingin mengisi tiket contoh untuk preview UI).',
      )
      return
    }

    console.log('\n=== Mode --demo: Mengisi Data Contoh Operasional ===')
    const managerId = Object.entries(seededUserIds).find(([k]) =>
      k.startsWith('manager_it:'),
    )?.[1]
    const itSupportId = Object.entries(seededUserIds).find(([k]) =>
      k.startsWith('it_support:'),
    )?.[1]

    // 1) Contoh invitation link lokasi Head Office (idempotent)
    const demoInviteCode = 'HO-DEMO-2026'
    let [invite] = await db
      .select()
      .from(invitations)
      .where(eq(invitations.code, demoInviteCode))
      .limit(1)

    if (!invite) {
      ;[invite] = await db
        .insert(invitations)
        .values({
          code: demoInviteCode,
          mode: 'location_shared',
          locationUnit: 'Head Office',
          maxUses: null,
          usedCount: 2,
          isActive: true,
          createdById: managerId ?? null,
        })
        .returning()
    }

    // 2) Contoh 2 pelapor Telegram (Head Office & Site Proyek)
    const demoReportersSpec = [
      {
        telegramUserId: '900000001',
        telegramChatId: '900000001',
        telegramUsername: 'drafter_ho_demo',
        fullName: 'Andi Pratama (Demo)',
        locationUnit: 'Head Office — Divisi Teknik',
      },
      {
        telegramUserId: '900000002',
        telegramChatId: '900000002',
        telegramUsername: 'admin_site_demo',
        fullName: 'Dewi Lestari (Demo)',
        locationUnit: 'Site Proyek Konstruksi A',
      },
    ]

    const reporterIds: string[] = []
    for (const repSpec of demoReportersSpec) {
      let [rep] = await db
        .select()
        .from(telegramReporters)
        .where(eq(telegramReporters.telegramUserId, repSpec.telegramUserId))
        .limit(1)
      if (!rep) {
        ;[rep] = await db
          .insert(telegramReporters)
          .values({
            ...repSpec,
            onboardingState: 'active',
            invitationId: invite.id,
            isActive: true,
          })
          .returning()
      }
      reporterIds.push(rep.id)
    }

    const existingTickets = await db.select({ id: tickets.id }).from(tickets).limit(1)
    if (existingTickets.length > 0) {
      console.log('  [SKIP] Tabel tickets sudah berisi data; tiket demo tidak ditambahkan ulang.')
      return
    }

    const demoTicketsSpec = [
      {
        reporterIdx: 1,
        kategori: 'jaringan' as const,
        dampak: 'Tinggi' as const,
        urgensi: 'Tinggi' as const,
        status: 'open' as const,
        pesanAwal: 'Min internet di site proyek A mati total dari jam 9, semua staf gak bisa kirim laporan harian',
        ringkasan: 'Koneksi internet utama Site Proyek A terputus total sehingga menghambat pelaporan harian seluruh tim.',
        alasan: 'Gangguan melumpuhkan seluruh tim site proyek dengan tenggat pelaporan hari ini.',
        klarifikasi: 0,
      },
      {
        reporterIdx: 0,
        kategori: 'printer' as const,
        dampak: 'Sedang' as const,
        urgensi: 'Tinggi' as const,
        status: 'in_progress' as const,
        pesanAwal: 'Printer A3 ruang teknik paper jam terus, sore ini mau cetak gambar tender',
        ringkasan: 'Printer A3 bersama ruang teknik mengalami paper jam menjelang pencetakan dokumen tender sore ini.',
        alasan: 'Memengaruhi perangkat bersama divisi teknik dengan tenggat tender hari yang sama.',
        klarifikasi: 1,
      },
      {
        reporterIdx: 0,
        kategori: 'akun' as const,
        dampak: 'Rendah' as const,
        urgensi: 'Tinggi' as const,
        status: 'open' as const,
        pesanAwal: 'Email kantor saya terkunci gak bisa login, padahal mau kirim dokumen penawaran siang ini',
        ringkasan: 'Akun email kantor satu karyawan terkunci menjelang pengiriman dokumen penawaran hari ini.',
        alasan: 'Terdampak satu pengguna namun tenggat pengiriman penawaran hari ini tanpa workaround.',
        klarifikasi: 1,
      },
      {
        reporterIdx: 1,
        kategori: 'hardware' as const,
        dampak: 'Rendah' as const,
        urgensi: 'Sedang' as const,
        status: 'in_progress' as const,
        pesanAwal: 'Laptop saya layarnya mulai berkedip garis hijau, sementara masih bisa dipakai sambil colok monitor',
        ringkasan: 'Layar laptop karyawan berkedip bergaris; sementara masih beroperasi memakai monitor eksternal.',
        alasan: 'Satu perangkat terdampak dengan workaround monitor eksternal tersedia.',
        klarifikasi: 1,
      },
      {
        reporterIdx: 0,
        kategori: 'software' as const,
        dampak: 'Rendah' as const,
        urgensi: 'Rendah' as const,
        status: 'resolved' as const,
        pesanAwal: 'Siang mas, minggu depan bisa bantu install AutoCAD di laptop karyawan baru?',
        ringkasan: 'Permintaan instalasi standar AutoCAD pada laptop karyawan baru untuk minggu depan.',
        alasan: 'Permintaan layanan rutin satu pengguna tanpa tenggat mendesak.',
        klarifikasi: 0,
      },
    ]

    for (const item of demoTicketsSpec) {
      const prioritas = computeItilPriority(item.dampak, item.urgensi)
      const nowIso = new Date().toISOString()

      await db.transaction(async (tx) => {
        const ticketCode = await nextTicketCode(tx)
        const [sess] = await tx
          .insert(triageSessions)
          .values({
            reporterId: reporterIds[item.reporterIdx],
            telegramChatId: demoReportersSpec[item.reporterIdx].telegramChatId,
            status: 'completed',
            clarificationCount: item.klarifikasi,
            conversationMessages: [
              { role: 'user', text: item.pesanAwal, timestamp: nowIso },
            ],
            triageMode: 'llm_auto',
            draftKategori: item.kategori,
            draftDampak: item.dampak,
            draftUrgensi: item.urgensi,
            draftPrioritas: prioritas,
            draftRingkasan: item.ringkasan,
            draftAlasan: item.alasan,
            completedAt: new Date(),
          })
          .returning()

        const [tkt] = await tx
          .insert(tickets)
          .values({
            ticketCode,
            sessionId: sess.id,
            reporterId: reporterIds[item.reporterIdx],
            assignedToId: item.status === 'open' ? null : (itSupportId ?? null),
            status: item.status,
            triageMode: 'llm_auto',
            kategori: item.kategori,
            dampak: item.dampak,
            urgensi: item.urgensi,
            prioritas,
            ringkasanMasalah: item.ringkasan,
            alasanTriase: item.alasan,
            pesanAwal: item.pesanAwal,
            transkripLengkap: `Pelapor: ${item.pesanAwal}`,
            jumlahKlarifikasi: item.klarifikasi,
            inProgressAt:
              item.status === 'in_progress' || item.status === 'resolved'
                ? new Date()
                : null,
            resolvedAt: item.status === 'resolved' ? new Date() : null,
            catatanPenyelesaian:
              item.status === 'resolved'
                ? 'AutoCAD terpasang dan lisensi aktif.'
                : null,
          })
          .returning()

        await tx.insert(triageSnapshots).values({
          sessionId: sess.id,
          ticketId: tkt.id,
          stage: 'first_message',
          roundNumber: 0,
          modelName: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
          kategori: item.kategori,
          dampak: item.dampak,
          urgensi: item.urgensi,
          prioritas,
          butuhKlarifikasi: item.klarifikasi > 0,
          pertanyaanKlarifikasi:
            item.klarifikasi > 0
              ? 'Apakah kendala ini berdampak ke rekan lain dan ada tenggat hari ini?'
              : null,
          ringkasanMasalah: item.ringkasan,
          alasanSingkat: item.alasan,
        })

        console.log(`  [OK]   ${ticketCode} (${prioritas} | ${item.kategori} | ${item.status})`)
      })
    }
  } finally {
    await closeDb()
  }
}

main().catch((err) => {
  console.error('[GALAT SEED]', err)
  process.exit(1)
})
