import crypto from 'node:crypto'
import { config } from 'dotenv'
import { eq, inArray, or } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Muat .env.local/.env sebelum membaca DATABASE_URL untuk uji integrasi PostgreSQL lokal
config({ path: ['.env.local', '.env'] })

import type { Database } from '#/db'
import * as schema from '#/db/schema'
import {
  telegramReporters,
  ticketCorrections,
  tickets,
  triageSessions,
  triageSnapshots,
  user,
} from '#/db/schema'
import type { TicketStatus, TriageMode } from '#/domain/ticket'
import type {
  ImpactLevel,
  PriorityLevel,
  TicketCategory,
  UrgencyLevel,
} from '#/domain/triage'
import {
  correctTicketTriage,
  getTicketDetail,
  listTickets,
  TicketServiceError,
  updateTicketStatus,
} from './ticket-service'

describe('Integrasi Ticket Service (PostgreSQL lokal) — BB-08 & BB-09', () => {
  const runId = crypto.randomUUID().replace(/-/g, '').slice(0, 8)
  const numericPrefix = String(
    700000 + (Number.parseInt(runId.slice(0, 4), 16) % 200000),
  )

  let pool: Pool
  let db: Database
  let seqCounter = 0

  const createdUserIds: string[] = []
  const createdReporterIds: string[] = []
  const createdSessionIds: string[] = []
  const createdTicketIds: string[] = []

  let activeItStaffId: string
  let activeManagerId: string
  let inactiveStaffId: string
  let reporterHoId: string
  let reporterSiteId: string
  let reporterHoChatId: string

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL tidak ditemukan di lingkungan uji (pastikan web/.env terkonfigurasi).',
      )
    }

    pool = new Pool({ connectionString })
    db = drizzle(pool, { schema }) as unknown as Database
    await pool.query('SELECT 1')

    // Siapkan pengguna staf IT aktif, manajer aktif, dan staf nonaktif khusus pengujian ini
    activeItStaffId = `usr-it-${runId}`
    activeManagerId = `usr-mgr-${runId}`
    inactiveStaffId = `usr-off-${runId}`

    await db.insert(user).values([
      {
        id: activeItStaffId,
        name: `IT Support Uji ${runId}`,
        email: `it.${runId}@ptxyz.test`,
        emailVerified: true,
        role: 'it_support',
        isActive: true,
      },
      {
        id: activeManagerId,
        name: `Manager IT Uji ${runId}`,
        email: `mgr.${runId}@ptxyz.test`,
        emailVerified: true,
        role: 'manager_it',
        isActive: true,
      },
      {
        id: inactiveStaffId,
        name: `IT Nonaktif Uji ${runId}`,
        email: `off.${runId}@ptxyz.test`,
        emailVerified: true,
        role: 'it_support',
        isActive: false,
      },
    ])
    createdUserIds.push(activeItStaffId, activeManagerId, inactiveStaffId)

    reporterHoChatId = `${numericPrefix}001`
    const [repHo] = await db
      .insert(telegramReporters)
      .values({
        telegramUserId: reporterHoChatId,
        telegramChatId: reporterHoChatId,
        telegramUsername: `pelapor_ho_${runId}`,
        fullName: `Budi Santoso ${runId}`,
        locationUnit: `Head Office Teknik ${runId}`,
        onboardingState: 'active',
        isActive: true,
      })
      .returning()

    const siteChatId = `${numericPrefix}002`
    const [repSite] = await db
      .insert(telegramReporters)
      .values({
        telegramUserId: siteChatId,
        telegramChatId: siteChatId,
        telegramUsername: null,
        fullName: `Sari Wijaya ${runId}`,
        locationUnit: `Site Proyek Bali ${runId}`,
        onboardingState: 'active',
        isActive: true,
      })
      .returning()

    if (!repHo || !repSite) {
      throw new Error('Gagal membuat data pelapor uji.')
    }

    reporterHoId = repHo.id
    reporterSiteId = repSite.id
    createdReporterIds.push(reporterHoId, reporterSiteId)
  })

  afterAll(async () => {
    if (!db || !pool) return

    // Bersihkan hanya baris milik pengujian ini mengikuti urutan relasi foreign key
    if (createdTicketIds.length > 0) {
      await db
        .delete(ticketCorrections)
        .where(inArray(ticketCorrections.ticketId, createdTicketIds))
    }
    if (createdSessionIds.length > 0 || createdTicketIds.length > 0) {
      const conditions = []
      if (createdSessionIds.length > 0) {
        conditions.push(inArray(triageSnapshots.sessionId, createdSessionIds))
      }
      if (createdTicketIds.length > 0) {
        conditions.push(inArray(triageSnapshots.ticketId, createdTicketIds))
      }
      const snapshotWhere =
        conditions.length === 1 ? conditions[0] : or(...conditions)
      if (snapshotWhere) {
        await db.delete(triageSnapshots).where(snapshotWhere)
      }
    }
    if (createdTicketIds.length > 0) {
      await db.delete(tickets).where(inArray(tickets.id, createdTicketIds))
    }
    if (createdSessionIds.length > 0) {
      await db
        .delete(triageSessions)
        .where(inArray(triageSessions.id, createdSessionIds))
    }
    if (createdReporterIds.length > 0) {
      await db
        .delete(telegramReporters)
        .where(inArray(telegramReporters.id, createdReporterIds))
    }
    if (createdUserIds.length > 0) {
      await db.delete(user).where(inArray(user.id, createdUserIds))
    }

    await pool.end()
  })

  async function seedTestTicket(params: {
    reporterId?: string
    status?: TicketStatus
    triageMode?: TriageMode
    kategori: TicketCategory | null
    dampak: ImpactLevel | null
    urgensi: UrgencyLevel | null
    prioritas: PriorityLevel
    ringkasanMasalah: string
    alasanTriase?: string | null
    assignedToId?: string | null
    createdAt?: Date
    withPairedSnapshots?: boolean
  }) {
    seqCounter += 1
    const ticketCode = `TKT-${runId.toUpperCase()}-${String(seqCounter).padStart(2, '0')}`
    const reporterId = params.reporterId ?? reporterHoId
    const createdAt = params.createdAt ?? new Date()

    const [sess] = await db
      .insert(triageSessions)
      .values({
        reporterId,
        telegramChatId: reporterHoChatId,
        status: 'completed',
        clarificationCount: params.withPairedSnapshots ? 1 : 0,
        conversationMessages: [
          {
            role: 'user',
            text: `Pesan awal uji ${ticketCode}`,
            timestamp: createdAt.toISOString(),
          },
          ...(params.withPairedSnapshots
            ? [
                {
                  role: 'assistant' as const,
                  text: 'Apakah kendala ini memengaruhi rekan satu tim?',
                  timestamp: new Date(createdAt.getTime() + 1000).toISOString(),
                },
                {
                  role: 'user' as const,
                  text: 'Ya, satu ruangan proyek tidak bisa akses internet.',
                  timestamp: new Date(createdAt.getTime() + 2000).toISOString(),
                },
              ]
            : []),
        ],
        triageMode: params.triageMode ?? 'llm_auto',
        completedAt: createdAt,
        createdAt,
        updatedAt: createdAt,
      })
      .returning()

    if (!sess) {
      throw new Error('Gagal membuat sesi triase uji.')
    }
    createdSessionIds.push(sess.id)

    const [ticket] = await db
      .insert(tickets)
      .values({
        ticketCode,
        sessionId: sess.id,
        reporterId,
        assignedToId: params.assignedToId ?? null,
        status: params.status ?? 'open',
        triageMode: params.triageMode ?? 'llm_auto',
        kategori: params.kategori,
        dampak: params.dampak,
        urgensi: params.urgensi,
        prioritas: params.prioritas,
        ringkasanMasalah: params.ringkasanMasalah,
        alasanTriase: params.alasanTriase ?? 'Alasan triase uji otomatis.',
        pesanAwal: `Pesan awal uji ${ticketCode}`,
        transkripLengkap: `Pelapor: Pesan awal uji ${ticketCode}`,
        jumlahKlarifikasi: params.withPairedSnapshots ? 1 : 0,
        createdAt,
        updatedAt: createdAt,
      })
      .returning()

    if (!ticket) {
      throw new Error('Gagal membuat tiket uji.')
    }
    createdTicketIds.push(ticket.id)

    if (params.withPairedSnapshots) {
      await db.insert(triageSnapshots).values([
        {
          sessionId: sess.id,
          ticketId: ticket.id,
          stage: 'first_message',
          roundNumber: 0,
          modelName: 'gemini-2.5-flash',
          kategori: 'jaringan',
          dampak: 'Rendah',
          urgensi: 'Sedang',
          prioritas: 'P4',
          butuhKlarifikasi: true,
          pertanyaanKlarifikasi: 'Apakah kendala ini memengaruhi rekan satu tim?',
          ringkasanMasalah: 'Internet lambat di ruang kerja.',
          alasanSingkat: 'Informasi cakupan dampak awal masih terbatas.',
          latencyMs: 640,
          createdAt,
        },
        {
          sessionId: sess.id,
          ticketId: ticket.id,
          stage: 'post_clarification',
          roundNumber: 1,
          modelName: 'gemini-2.5-flash',
          kategori: 'jaringan',
          dampak: 'Tinggi',
          urgensi: 'Tinggi',
          prioritas: 'P1',
          butuhKlarifikasi: false,
          pertanyaanKlarifikasi: null,
          ringkasanMasalah: params.ringkasanMasalah,
          alasanSingkat: 'Seluruh tim site proyek terputus menjelang laporan harian.',
          latencyMs: 710,
          createdAt: new Date(createdAt.getTime() + 3000),
        },
      ])
    }

    return ticket
  }

  describe('BB-08: Penyaringan & pengurutan antrean tiket (listTickets)', () => {
    it('mengurutkan P1 -> P2 -> P3 -> P4 (dan terbaru dulu) serta menyaring berdasarkan kategori, prioritas, status, triageMode, dan search', async () => {
      const baseTime = new Date('2026-12-10T08:00:00.000Z')

      const tktP4 = await seedTestTicket({
        reporterId: reporterHoId,
        status: 'resolved',
        triageMode: 'llm_auto',
        kategori: 'software',
        dampak: 'Rendah',
        urgensi: 'Rendah',
        prioritas: 'P4',
        ringkasanMasalah: `Instalasi AutoCAD karyawan baru ${runId}`,
        createdAt: new Date(baseTime.getTime() + 40_000),
      })

      const tktP2 = await seedTestTicket({
        reporterId: reporterHoId,
        status: 'in_progress',
        triageMode: 'llm_auto',
        kategori: 'printer',
        dampak: 'Sedang',
        urgensi: 'Tinggi',
        prioritas: 'P2',
        ringkasanMasalah: `Printer A3 ruang teknik macet ${runId}`,
        assignedToId: activeItStaffId,
        createdAt: new Date(baseTime.getTime() + 30_000),
      })

      const tktP3Fallback = await seedTestTicket({
        reporterId: reporterSiteId,
        status: 'open',
        triageMode: 'manual_fallback',
        kategori: null,
        dampak: null,
        urgensi: null,
        prioritas: 'P3',
        ringkasanMasalah: `Laporan manual jaringan gudang ${runId}`,
        alasanTriase: null,
        createdAt: new Date(baseTime.getTime() + 20_000),
      })

      const tktP1Older = await seedTestTicket({
        reporterId: reporterSiteId,
        status: 'open',
        triageMode: 'llm_auto',
        kategori: 'jaringan',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        prioritas: 'P1',
        ringkasanMasalah: `Internet utama site proyek mati total ${runId}`,
        createdAt: new Date(baseTime.getTime() + 10_000),
        withPairedSnapshots: true,
      })

      const tktP1Newer = await seedTestTicket({
        reporterId: reporterHoId,
        status: 'open',
        triageMode: 'llm_auto',
        kategori: 'akun',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        prioritas: 'P1',
        ringkasanMasalah: `Server autentikasi email kantor terkunci ${runId}`,
        createdAt: new Date(baseTime.getTime() + 50_000),
      })

      // 1. Uji pengurutan P1 (terbaru dulu) -> P2 -> P3 -> P4 pada subset runId
      const ordered = await listTickets(db, { search: runId })
      expect(ordered.items.map((item) => item.id)).toEqual([
        tktP1Newer.id,
        tktP1Older.id,
        tktP2.id,
        tktP3Fallback.id,
        tktP4.id,
      ])

      // Pastikan ringkasan KPI menghitung tiket uji yang aktif
      expect(ordered.summary.total).toBeGreaterThanOrEqual(5)
      expect(ordered.summary.open).toBeGreaterThanOrEqual(3)
      expect(ordered.summary.inProgress).toBeGreaterThanOrEqual(1)
      expect(ordered.summary.p1Open).toBeGreaterThanOrEqual(2)
      expect(ordered.summary.manualFallback).toBeGreaterThanOrEqual(1)

      // 2. Filter kategori
      const byCategory = await listTickets(db, {
        kategori: 'printer',
        search: runId,
      })
      expect(byCategory.items.map((item) => item.id)).toEqual([tktP2.id])
      expect(byCategory.items[0]?.assignedTo?.id).toBe(activeItStaffId)

      // 3. Filter prioritas
      const byPriority = await listTickets(db, {
        prioritas: 'P1',
        search: runId,
      })
      expect(byPriority.items.map((item) => item.id)).toEqual([
        tktP1Newer.id,
        tktP1Older.id,
      ])

      // 4. Filter status
      const byStatus = await listTickets(db, {
        status: 'resolved',
        search: runId,
      })
      expect(byStatus.items.map((item) => item.id)).toEqual([tktP4.id])

      // 5. Filter triageMode
      const byMode = await listTickets(db, {
        triageMode: 'manual_fallback',
        search: runId,
      })
      expect(byMode.items.map((item) => item.id)).toEqual([tktP3Fallback.id])

      // 6. Search case-insensitive pada kode tiket, pelapor, dan lokasi
      const byTicketCode = await listTickets(db, {
        search: tktP2.ticketCode.toLowerCase(),
      })
      expect(byTicketCode.items.map((item) => item.id)).toEqual([tktP2.id])

      const byLocation = await listTickets(db, {
        search: `site proyek bali ${runId}`.toUpperCase(),
      })
      expect(byLocation.items.map((item) => item.id)).toEqual([
        tktP1Older.id,
        tktP3Fallback.id,
      ])

      // 7. Pastikan getTicketDetail memuat snapshot berpasangan & staf aktif saja
      const detail = await getTicketDetail(db, tktP1Older.id)
      expect(detail).not.toBeNull()
      expect(detail?.triageSnapshots.map((s) => s.stage)).toEqual([
        'first_message',
        'post_clarification',
      ])
      expect(detail?.conversationMessages).toHaveLength(3)
      const staffIds = detail?.staffOptions.map((s) => s.id) ?? []
      expect(staffIds).toContain(activeItStaffId)
      expect(staffIds).toContain(activeManagerId)
      expect(staffIds).not.toContain(inactiveStaffId)

      // UUID tidak valid harus mengembalikan null tanpa galat PostgreSQL
      expect(await getTicketDetail(db, 'bukan-uuid')).toBeNull()
    })
  })

  describe('BB-09: Koreksi triase dengan hitung ulang ITIL 4 & audit (correctTicketTriage)', () => {
    it('menghitung ulang prioritas secara deterministik (Rendah+Rendah P4 -> Tinggi+Tinggi P1), menandai isCorrected, dan mencatat baris audit', async () => {
      const target = await seedTestTicket({
        reporterId: reporterHoId,
        status: 'open',
        triageMode: 'llm_auto',
        kategori: 'software',
        dampak: 'Rendah',
        urgensi: 'Rendah',
        prioritas: 'P4',
        ringkasanMasalah: `Aplikasi ERP gagal dibuka seluruh akuntansi ${runId}`,
      })

      const result = await correctTicketTriage(db, {
        ticketId: target.id,
        kategori: 'jaringan',
        dampak: 'Tinggi',
        urgensi: 'Tinggi',
        catatanKoreksi:
          'Setelah dicek ternyata server database ERP tidak terjangkau seluruh divisi keuangan.',
        actorUserId: activeItStaffId,
      })

      expect(result.ticket.kategori).toBe('jaringan')
      expect(result.ticket.dampak).toBe('Tinggi')
      expect(result.ticket.urgensi).toBe('Tinggi')
      expect(result.ticket.prioritas).toBe('P1')
      expect(result.ticket.isCorrected).toBe(true)

      expect(result.correction.oldKategori).toBe('software')
      expect(result.correction.newKategori).toBe('jaringan')
      expect(result.correction.oldDampak).toBe('Rendah')
      expect(result.correction.newDampak).toBe('Tinggi')
      expect(result.correction.oldUrgensi).toBe('Rendah')
      expect(result.correction.newUrgensi).toBe('Tinggi')
      expect(result.correction.oldPrioritas).toBe('P4')
      expect(result.correction.newPrioritas).toBe('P1')
      expect(result.correction.correctedById).toBe(activeItStaffId)

      // Verifikasi baris audit tersimpan permanen & terbaca pada getTicketDetail
      const auditRows = await db
        .select()
        .from(ticketCorrections)
        .where(eq(ticketCorrections.ticketId, target.id))
      expect(auditRows).toHaveLength(1)

      const detail = await getTicketDetail(db, target.id)
      expect(detail?.ticket.isCorrected).toBe(true)
      expect(detail?.ticket.prioritas).toBe('P1')
      expect(detail?.ticketCorrections).toHaveLength(1)
      expect(detail?.ticketCorrections[0]?.correctedBy.name).toBe(
        `IT Support Uji ${runId}`,
      )

      // Catatan koreksi kosong harus ditolak oleh validasi Zod
      await expect(
        correctTicketTriage(db, {
          ticketId: target.id,
          kategori: 'jaringan',
          dampak: 'Sedang',
          urgensi: 'Sedang',
          catatanKoreksi: '   ',
          actorUserId: activeItStaffId,
        }),
      ).rejects.toThrow()
    })

    it('melengkapi tiket manual_fallback yang label awalnya null menjadi prioritas ITIL 4 terhitung dan merekam old* bernilai null pada audit', async () => {
      const fallbackTicket = await seedTestTicket({
        reporterId: reporterSiteId,
        status: 'open',
        triageMode: 'manual_fallback',
        kategori: null,
        dampak: null,
        urgensi: null,
        prioritas: 'P3',
        ringkasanMasalah: `Switch LAN gudang padam saat gangguan Gemini ${runId}`,
        alasanTriase: null,
      })

      const corrected = await correctTicketTriage(db, {
        ticketId: fallbackTicket.id,
        kategori: 'jaringan',
        dampak: 'Tinggi',
        urgensi: 'Sedang',
        catatanKoreksi: 'Klasifikasi manual staf IT: berdampak ke seluruh gudang.',
        actorUserId: activeManagerId,
      })

      expect(corrected.ticket.prioritas).toBe('P2')
      expect(corrected.ticket.isCorrected).toBe(true)
      expect(corrected.correction.oldKategori).toBeNull()
      expect(corrected.correction.oldDampak).toBeNull()
      expect(corrected.correction.oldUrgensi).toBeNull()
      expect(corrected.correction.oldPrioritas).toBe('P3')
      expect(corrected.correction.newKategori).toBe('jaringan')
      expect(corrected.correction.newPrioritas).toBe('P2')
    })
  })

  describe('BB-09: Pembaruan status siklus hidup & notifikasi pelapor (updateTicketStatus)', () => {
    it('memperbarui timestamp inProgressAt dan resolvedAt, menolak transisi tidak valid (resolved -> open), serta mengembalikan statusChanged dan telegramChatId', async () => {
      const target = await seedTestTicket({
        reporterId: reporterHoId,
        status: 'open',
        triageMode: 'llm_auto',
        kategori: 'hardware',
        dampak: 'Sedang',
        urgensi: 'Sedang',
        prioritas: 'P3',
        ringkasanMasalah: `Keyboard laptop rusak sebagian tombol ${runId}`,
      })

      // 1. open -> in_progress mengisi inProgressAt dan penugasan petugas
      const toInProgress = await updateTicketStatus(db, {
        ticketId: target.id,
        status: 'in_progress',
        assignedToId: activeItStaffId,
        catatanPenyelesaian: 'Sedang disiapkan keyboard pengganti.',
        actorUserId: activeItStaffId,
      })

      expect(toInProgress.statusChanged).toBe(true)
      expect(toInProgress.oldStatus).toBe('open')
      expect(toInProgress.newStatus).toBe('in_progress')
      expect(toInProgress.telegramChatId).toBe(reporterHoChatId)
      expect(toInProgress.ticket.assignedToId).toBe(activeItStaffId)
      expect(toInProgress.ticket.inProgressAt).toBeInstanceOf(Date)
      expect(toInProgress.ticket.resolvedAt).toBeNull()

      // 2. Pembaruan catatan tanpa mengubah status harus menghasilkan statusChanged: false
      const noteOnly = await updateTicketStatus(db, {
        ticketId: target.id,
        status: 'in_progress',
        catatanPenyelesaian: 'Keyboard pengganti sudah tiba, sedang dipasang.',
        actorUserId: activeItStaffId,
      })
      expect(noteOnly.statusChanged).toBe(false)
      expect(noteOnly.ticket.inProgressAt?.getTime()).toBe(
        toInProgress.ticket.inProgressAt?.getTime(),
      )

      // 3. in_progress -> resolved mengisi resolvedAt
      const toResolved = await updateTicketStatus(db, {
        ticketId: target.id,
        status: 'resolved',
        catatanPenyelesaian: 'Keyboard baru terpasang dan diuji normal.',
        actorUserId: activeItStaffId,
      })
      expect(toResolved.statusChanged).toBe(true)
      expect(toResolved.oldStatus).toBe('in_progress')
      expect(toResolved.newStatus).toBe('resolved')
      expect(toResolved.telegramChatId).toBe(reporterHoChatId)
      expect(toResolved.ticket.resolvedAt).toBeInstanceOf(Date)

      // 4. Transisi tidak valid: resolved -> open harus ditolak dengan TicketServiceError
      await expect(
        updateTicketStatus(db, {
          ticketId: target.id,
          status: 'open',
          actorUserId: activeManagerId,
        }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof TicketServiceError &&
          err.code === 'INVALID_TRANSITION',
      )

      // 5. Penugasan ke staf yang nonaktif harus ditolak
      await expect(
        updateTicketStatus(db, {
          ticketId: target.id,
          status: 'in_progress',
          assignedToId: inactiveStaffId,
          actorUserId: activeManagerId,
        }),
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof TicketServiceError && err.code === 'INVALID_ASSIGNEE',
      )

      // 6. Transisi sah: resolved -> in_progress membuka kembali tiket dan mengosongkan resolvedAt
      const reopened = await updateTicketStatus(db, {
        ticketId: target.id,
        status: 'in_progress',
        catatanPenyelesaian: 'Pelapor melapor tombol spasi masih macet.',
        actorUserId: activeItStaffId,
      })
      expect(reopened.statusChanged).toBe(true)
      expect(reopened.ticket.resolvedAt).toBeNull()
      expect(reopened.ticket.inProgressAt?.getTime()).toBe(
        toInProgress.ticket.inProgressAt?.getTime(),
      )

      // 7. Transisi sah: in_progress -> cancelled mengisi cancelledAt
      const cancelled = await updateTicketStatus(db, {
        ticketId: target.id,
        status: 'cancelled',
        catatanPenyelesaian: 'Dibatalkan atas permintaan pelapor.',
        actorUserId: activeManagerId,
      })
      expect(cancelled.statusChanged).toBe(true)
      expect(cancelled.ticket.cancelledAt).toBeInstanceOf(Date)
    })
  })
})
