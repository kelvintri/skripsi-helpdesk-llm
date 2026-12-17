import crypto from 'node:crypto'
import { config } from 'dotenv'
import { inArray } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Muat .env.local/.env sebelum membaca DATABASE_URL untuk uji integrasi PostgreSQL lokal
config({ path: ['.env.local', '.env'] })

import type { Database } from '#/db'
import * as schema from '#/db/schema'
import {
  telegramReporters,
  tickets,
  triageSessions,
  triageSnapshots,
} from '#/db/schema'
import {
  ReportValidationError,
  TICKETS_CSV_HEADERS,
  buildTicketsCsv,
  escapeCsvCell,
  getServiceReport,
  parseReportDateRange,
} from './report-service'

/**
 * Parser CSV RFC 4180 sederhana untuk memverifikasi isi sel kutipan/baris baru pada pengujian.
 */
function parseCsvRows(csvContent: string): string[][] {
  const withoutBom = csvContent.startsWith('\uFEFF')
    ? csvContent.slice(1)
    : csvContent

  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < withoutBom.length; i += 1) {
    const ch = withoutBom[i]
    if (inQuotes) {
      if (ch === '"') {
        if (withoutBom[i + 1] === '"') {
          currentCell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        currentCell += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentCell)
      currentCell = ''
    } else if (ch === '\r' && withoutBom[i + 1] === '\n') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
      i += 1
    } else if (ch === '\n') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
    } else {
      currentCell += ch
    }
  }

  currentRow.push(currentCell)
  rows.push(currentRow)
  return rows
}

describe('Report Service Pure Helpers', () => {
  it('parseReportDateRange parses empty, single-sided, and inclusive UTC date bounds', () => {
    const empty = parseReportDateRange({})
    expect(empty).toEqual({
      startDate: null,
      endDate: null,
      startAt: null,
      endAt: null,
    })

    const bounded = parseReportDateRange({
      startDate: '2024-05-01',
      endDate: '2024-05-31',
    })
    expect(bounded.startDate).toBe('2024-05-01')
    expect(bounded.endDate).toBe('2024-05-31')
    expect(bounded.startAt?.toISOString()).toBe('2024-05-01T00:00:00.000Z')
    expect(bounded.endAt?.toISOString()).toBe('2024-05-31T23:59:59.999Z')
  })

  it('parseReportDateRange rejects invalid calendar dates and inverted ranges', () => {
    expect(() =>
      parseReportDateRange({ startDate: '2024-02-30' }),
    ).toThrow(ReportValidationError)
    expect(() =>
      parseReportDateRange({ endDate: '31-05-2024' }),
    ).toThrow(ReportValidationError)
    expect(() =>
      parseReportDateRange({
        startDate: '2024-06-01',
        endDate: '2024-05-31',
      }),
    ).toThrow(ReportValidationError)
  })

  it('escapeCsvCell preserves ticket codes & Indonesian text while quoting special chars and neutralizing formulas', () => {
    expect(escapeCsvCell(null)).toBe('')
    expect(escapeCsvCell(undefined)).toBe('')
    expect(escapeCsvCell('TKT-2024-0001')).toBe('TKT-2024-0001')
    expect(escapeCsvCell('Head Office - Finance')).toBe('Head Office - Finance')
    expect(escapeCsvCell('Printer macet, kertas "A4"\nbutuh cek')).toBe(
      '"Printer macet, kertas ""A4""\nbutuh cek"',
    )
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`)
    expect(escapeCsvCell('+1+1')).toBe(`'+1+1`)
    expect(escapeCsvCell('-2+3')).toBe(`'-2+3`)
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe(`'@SUM(A1:A2)`)
  })
})

describe('BB-10 Service Report & Paired CSV Export (PostgreSQL lokal)', () => {
  const runTag = crypto.randomBytes(3).toString('hex').toUpperCase()
  const telegramUserId = `rpt_${runTag}`

  let pool: Pool
  let db: Database

  const createdReporterIds: string[] = []
  const createdSessionIds: string[] = []
  const createdTicketIds: string[] = []

  // Gunakan jendela tanggal historis terisolasi agar tidak bertabrakan dengan uji paralel lain
  const testRange = parseReportDateRange({
    startDate: '2024-05-01',
    endDate: '2024-05-31',
  })

  const code1 = `TKT-R${runTag}-01`
  const code2 = `TKT-R${runTag}-02`
  const code3 = `TKT-R${runTag}-03`
  const code4 = `TKT-R${runTag}-04`
  const code5 = `TKT-R${runTag}-05`
  const code6 = `TKT-R${runTag}-06`
  const codeOutBefore = `TKT-R${runTag}-07`
  const codeOutAfter = `TKT-R${runTag}-08`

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

    const [reporter] = await db
      .insert(telegramReporters)
      .values({
        telegramUserId,
        telegramChatId: telegramUserId,
        telegramUsername: `pelapor_${runTag.toLowerCase()}`,
        fullName: 'Budi Santoso',
        locationUnit: 'Site Proyek Denpasar',
        onboardingState: 'active',
        isActive: true,
      })
      .returning({ id: telegramReporters.id })

    createdReporterIds.push(reporter.id)

    async function createSeedTicket(params: {
      ticketCode: string
      status: 'open' | 'in_progress' | 'resolved' | 'cancelled'
      triageMode: 'llm_auto' | 'manual_fallback'
      kategori: 'software' | 'hardware' | 'jaringan' | 'akun' | 'printer' | null
      dampak: 'Rendah' | 'Sedang' | 'Tinggi' | null
      urgensi: 'Rendah' | 'Sedang' | 'Tinggi' | null
      prioritas: 'P1' | 'P2' | 'P3' | 'P4'
      ringkasanMasalah: string
      jumlahKlarifikasi: number
      isCorrected: boolean
      createdAt: Date
      resolvedAt?: Date | null
      snapshots?: Array<{
        stage: 'first_message' | 'post_clarification'
        roundNumber: number
        kategori: 'software' | 'hardware' | 'jaringan' | 'akun' | 'printer'
        dampak: 'Rendah' | 'Sedang' | 'Tinggi'
        urgensi: 'Rendah' | 'Sedang' | 'Tinggi'
        prioritas: 'P1' | 'P2' | 'P3' | 'P4'
        createdAt: Date
      }>
    }) {
      const [session] = await db
        .insert(triageSessions)
        .values({
          reporterId: reporter.id,
          telegramChatId: telegramUserId,
          status: 'completed',
          clarificationCount: params.jumlahKlarifikasi,
          triageMode: params.triageMode,
          createdAt: params.createdAt,
          updatedAt: params.createdAt,
          completedAt: params.createdAt,
        })
        .returning({ id: triageSessions.id })
      createdSessionIds.push(session.id)

      const [ticket] = await db
        .insert(tickets)
        .values({
          ticketCode: params.ticketCode,
          sessionId: session.id,
          reporterId: reporter.id,
          status: params.status,
          triageMode: params.triageMode,
          kategori: params.kategori,
          dampak: params.dampak,
          urgensi: params.urgensi,
          prioritas: params.prioritas,
          ringkasanMasalah: params.ringkasanMasalah,
          alasanTriase: 'Alasan uji laporan',
          pesanAwal: 'Pesan awal uji laporan',
          transkripLengkap: '[Pelapor] Pesan awal uji laporan',
          jumlahKlarifikasi: params.jumlahKlarifikasi,
          isCorrected: params.isCorrected,
          createdAt: params.createdAt,
          resolvedAt: params.resolvedAt ?? null,
          updatedAt: params.resolvedAt ?? params.createdAt,
        })
        .returning({ id: tickets.id })
      createdTicketIds.push(ticket.id)

      if (params.snapshots && params.snapshots.length > 0) {
        await db.insert(triageSnapshots).values(
          params.snapshots.map((snap) => ({
            sessionId: session.id,
            ticketId: ticket.id,
            stage: snap.stage,
            roundNumber: snap.roundNumber,
            modelName: 'gemini-2.5-flash',
            kategori: snap.kategori,
            dampak: snap.dampak,
            urgensi: snap.urgensi,
            prioritas: snap.prioritas,
            butuhKlarifikasi: snap.stage === 'first_message',
            pertanyaanKlarifikasi:
              snap.stage === 'first_message'
                ? 'Berapa pengguna yang terdampak gangguan ini?'
                : null,
            ringkasanMasalah: params.ringkasanMasalah,
            alasanSingkat: 'Snapshot uji',
            latencyMs: 320,
            createdAt: snap.createdAt,
          })),
        )
      }
    }

    // 1) Software, P1, resolved dalam 60 menit, 2 putaran klarifikasi (P3 -> P2 -> P1)
    await createSeedTicket({
      ticketCode: code1,
      status: 'resolved',
      triageMode: 'llm_auto',
      kategori: 'software',
      dampak: 'Tinggi',
      urgensi: 'Tinggi',
      prioritas: 'P1',
      ringkasanMasalah: 'AutoCAD gagal buka, proyek "Jembatan A" berhenti',
      jumlahKlarifikasi: 2,
      isCorrected: false,
      createdAt: new Date('2024-05-01T00:00:00.000Z'),
      resolvedAt: new Date('2024-05-01T01:00:00.000Z'),
      snapshots: [
        {
          stage: 'first_message',
          roundNumber: 0,
          kategori: 'software',
          dampak: 'Sedang',
          urgensi: 'Sedang',
          prioritas: 'P3',
          createdAt: new Date('2024-05-01T00:00:00.000Z'),
        },
        {
          stage: 'post_clarification',
          roundNumber: 1,
          kategori: 'software',
          dampak: 'Tinggi',
          urgensi: 'Sedang',
          prioritas: 'P2',
          createdAt: new Date('2024-05-01T00:02:00.000Z'),
        },
        {
          stage: 'post_clarification',
          roundNumber: 2,
          kategori: 'software',
          dampak: 'Tinggi',
          urgensi: 'Tinggi',
          prioritas: 'P1',
          createdAt: new Date('2024-05-01T00:05:00.000Z'),
        },
      ],
    })

    // 2) Hardware, P2, resolved dalam 120 menit, dikoreksi, 1 klarifikasi (prioritas tetap P2)
    await createSeedTicket({
      ticketCode: code2,
      status: 'resolved',
      triageMode: 'llm_auto',
      kategori: 'hardware',
      dampak: 'Tinggi',
      urgensi: 'Sedang',
      prioritas: 'P2',
      ringkasanMasalah: 'Laptop site mati total saat presentasi progres',
      jumlahKlarifikasi: 1,
      isCorrected: true,
      createdAt: new Date('2024-05-10T08:00:00.000Z'),
      resolvedAt: new Date('2024-05-10T10:00:00.000Z'),
      snapshots: [
        {
          stage: 'first_message',
          roundNumber: 0,
          kategori: 'hardware',
          dampak: 'Tinggi',
          urgensi: 'Sedang',
          prioritas: 'P2',
          createdAt: new Date('2024-05-10T08:00:00.000Z'),
        },
        {
          stage: 'post_clarification',
          roundNumber: 1,
          kategori: 'hardware',
          dampak: 'Tinggi',
          urgensi: 'Sedang',
          prioritas: 'P2',
          createdAt: new Date('2024-05-10T08:03:00.000Z'),
        },
      ],
    })

    // 3) Jaringan, P3, in_progress, tanpa klarifikasi
    await createSeedTicket({
      ticketCode: code3,
      status: 'in_progress',
      triageMode: 'llm_auto',
      kategori: 'jaringan',
      dampak: 'Sedang',
      urgensi: 'Sedang',
      prioritas: 'P3',
      ringkasanMasalah: 'Koneksi VPN kantor pusat putus berkala',
      jumlahKlarifikasi: 0,
      isCorrected: false,
      createdAt: new Date('2024-05-15T09:00:00.000Z'),
      snapshots: [
        {
          stage: 'first_message',
          roundNumber: 0,
          kategori: 'jaringan',
          dampak: 'Sedang',
          urgensi: 'Sedang',
          prioritas: 'P3',
          createdAt: new Date('2024-05-15T09:00:00.000Z'),
        },
      ],
    })

    // 4) Akun, P4, open, dikoreksi
    await createSeedTicket({
      ticketCode: code4,
      status: 'open',
      triageMode: 'llm_auto',
      kategori: 'akun',
      dampak: 'Rendah',
      urgensi: 'Rendah',
      prioritas: 'P4',
      ringkasanMasalah: 'Minta reset kata sandi akun email baru',
      jumlahKlarifikasi: 0,
      isCorrected: true,
      createdAt: new Date('2024-05-20T14:00:00.000Z'),
      snapshots: [
        {
          stage: 'first_message',
          roundNumber: 0,
          kategori: 'akun',
          dampak: 'Rendah',
          urgensi: 'Rendah',
          prioritas: 'P4',
          createdAt: new Date('2024-05-20T14:00:00.000Z'),
        },
      ],
    })

    // 5) Printer, P4, cancelled
    await createSeedTicket({
      ticketCode: code5,
      status: 'cancelled',
      triageMode: 'llm_auto',
      kategori: 'printer',
      dampak: 'Rendah',
      urgensi: 'Sedang',
      prioritas: 'P4',
      ringkasanMasalah: 'Printer ruang admin kehabisan toner hitam',
      jumlahKlarifikasi: 0,
      isCorrected: false,
      createdAt: new Date('2024-05-25T16:00:00.000Z'),
      snapshots: [
        {
          stage: 'first_message',
          roundNumber: 0,
          kategori: 'printer',
          dampak: 'Rendah',
          urgensi: 'Sedang',
          prioritas: 'P4',
          createdAt: new Date('2024-05-25T16:00:00.000Z'),
        },
      ],
    })

    // 6) Fallback manual tanpa kategori pada milidetik akhir batas endDate inklusif
    await createSeedTicket({
      ticketCode: code6,
      status: 'open',
      triageMode: 'manual_fallback',
      kategori: null,
      dampak: null,
      urgensi: null,
      prioritas: 'P3',
      ringkasanMasalah: '=FORMULA_TEST laporan manual akhir bulan',
      jumlahKlarifikasi: 0,
      isCorrected: false,
      createdAt: new Date('2024-05-31T23:59:59.999Z'),
    })

    // 7) Di luar rentang (sebelum startDate) — wajib tidak ikut terhitung
    await createSeedTicket({
      ticketCode: codeOutBefore,
      status: 'resolved',
      triageMode: 'llm_auto',
      kategori: 'software',
      dampak: 'Tinggi',
      urgensi: 'Tinggi',
      prioritas: 'P1',
      ringkasanMasalah: 'Tiket di luar periode sebelum Mei 2024',
      jumlahKlarifikasi: 0,
      isCorrected: true,
      createdAt: new Date('2024-04-30T23:59:59.999Z'),
      resolvedAt: new Date('2024-05-01T00:10:00.000Z'),
    })

    // 8) Di luar rentang (sesudah endDate) — wajib tidak ikut terhitung
    await createSeedTicket({
      ticketCode: codeOutAfter,
      status: 'open',
      triageMode: 'llm_auto',
      kategori: 'hardware',
      dampak: 'Sedang',
      urgensi: 'Tinggi',
      prioritas: 'P2',
      ringkasanMasalah: 'Tiket di luar periode sesudah Mei 2024',
      jumlahKlarifikasi: 1,
      isCorrected: false,
      createdAt: new Date('2024-06-01T00:00:00.000Z'),
    })
  })

  afterAll(async () => {
    if (!db || !pool) return

    // Bersihkan hanya baris uji milik berkas ini sesuai urutan foreign key
    if (createdTicketIds.length > 0) {
      await db
        .delete(triageSnapshots)
        .where(inArray(triageSnapshots.ticketId, createdTicketIds))
      await db
        .delete(tickets)
        .where(inArray(tickets.id, createdTicketIds))
    }
    if (createdSessionIds.length > 0) {
      await db
        .delete(triageSnapshots)
        .where(inArray(triageSnapshots.sessionId, createdSessionIds))
      await db
        .delete(triageSessions)
        .where(inArray(triageSessions.id, createdSessionIds))
    }
    if (createdReporterIds.length > 0) {
      await db
        .delete(telegramReporters)
        .where(inArray(telegramReporters.id, createdReporterIds))
    }

    await pool.end()
  })

  it('aggregates tickets strictly within period range with 5 categories, 4 priorities, avgResolutionMinutes, and correctionRatePct', async () => {
    const report = await getServiceReport(db, testRange)

    expect(report.range).toEqual({
      startDate: '2024-05-01',
      endDate: '2024-05-31',
    })
    expect(report.totalTickets).toBe(6)
    expect(report.openCount).toBe(2)
    expect(report.inProgressCount).toBe(1)
    expect(report.resolvedCount).toBe(2)
    expect(report.cancelledCount).toBe(1)
    expect(report.manualFallbackCount).toBe(1)
    expect(report.correctedCount).toBe(2)
    expect(report.correctionRatePct).toBe(33.3)
    expect(report.avgClarificationRounds).toBe(0.5)
    expect(report.avgResolutionMinutes).toBe(90)
    expect(report.pairedClarificationCount).toBe(2)
    expect(report.pairedPriorityChangedCount).toBe(1)

    expect(report.byCategory).toEqual([
      { kategori: 'software', label: 'Software', count: 1, percentage: 16.7 },
      { kategori: 'hardware', label: 'Hardware', count: 1, percentage: 16.7 },
      { kategori: 'jaringan', label: 'Jaringan', count: 1, percentage: 16.7 },
      { kategori: 'akun', label: 'Akun', count: 1, percentage: 16.7 },
      { kategori: 'printer', label: 'Printer', count: 1, percentage: 16.7 },
      {
        kategori: 'unclassified',
        label: 'Belum Ditetapkan',
        count: 1,
        percentage: 16.7,
      },
    ])

    expect(report.byPriority).toEqual([
      { prioritas: 'P1', label: 'P1 — Kritis', count: 1, percentage: 16.7 },
      { prioritas: 'P2', label: 'P2 — Tinggi', count: 1, percentage: 16.7 },
      { prioritas: 'P3', label: 'P3 — Sedang', count: 2, percentage: 33.3 },
      { prioritas: 'P4', label: 'P4 — Rendah', count: 2, percentage: 33.3 },
    ])

    const returnedCodes = report.recentTickets.map((row) => row.ticketCode)
    expect(returnedCodes).toEqual([code6, code5, code4, code3, code2, code1])
    expect(returnedCodes).not.toContain(codeOutBefore)
    expect(returnedCodes).not.toContain(codeOutAfter)

    const resolvedRow1 = report.recentTickets.find((r) => r.ticketCode === code1)
    const openRow6 = report.recentTickets.find((r) => r.ticketCode === code6)
    expect(resolvedRow1?.resolutionMinutes).toBe(60)
    expect(openRow6?.resolutionMinutes).toBeNull()
    expect(openRow6?.kategori).toBeNull()
  })

  it('returns clean zeroed metrics and null avgResolutionMinutes for an empty date range', async () => {
    const emptyRange = parseReportDateRange({
      startDate: '2023-01-01',
      endDate: '2023-01-31',
    })

    const report = await getServiceReport(db, emptyRange)

    expect(report.totalTickets).toBe(0)
    expect(report.avgResolutionMinutes).toBeNull()
    expect(report.correctionRatePct).toBe(0)
    expect(report.avgClarificationRounds).toBe(0)
    expect(report.pairedClarificationCount).toBe(0)
    expect(report.pairedPriorityChangedCount).toBe(0)
    expect(report.byCategory).toHaveLength(5)
    expect(report.byCategory.every((item) => item.count === 0)).toBe(true)
    expect(report.byPriority).toHaveLength(4)
    expect(report.byPriority.every((item) => item.count === 0)).toBe(true)
    expect(report.recentTickets).toEqual([])
  })

  it('buildTicketsCsv emits UTF-8 BOM, exact headers, and paired first_* vs latest post_* snapshot columns', async () => {
    const csv = await buildTicketsCsv(db, testRange)

    expect(csv.startsWith('\uFEFF')).toBe(true)

    const parsed = parseCsvRows(csv)
    expect(parsed).toHaveLength(7)
    expect(parsed[0]).toEqual([...TICKETS_CSV_HEADERS])

    const headerIndex = new Map<string, number>()
    TICKETS_CSV_HEADERS.forEach((col, index) => {
      headerIndex.set(col, index)
    })

    const col = (row: string[], name: (typeof TICKETS_CSV_HEADERS)[number]) =>
      row[headerIndex.get(name) ?? -1]

    const dataRows = parsed.slice(1)
    const exportedCodes = dataRows.map((row) => col(row, 'ticket_code'))
    expect(exportedCodes).toEqual([code6, code5, code4, code3, code2, code1])
    expect(exportedCodes).not.toContain(codeOutBefore)
    expect(exportedCodes).not.toContain(codeOutAfter)

    // Verifikasi tiket berklarifikasi 2 putaran memuat snapshot first_message dan post_clarification terbaru
    const clarifiedRow = dataRows.find(
      (row) => col(row, 'ticket_code') === code1,
    )
    expect(clarifiedRow).toBeDefined()
    if (!clarifiedRow) return

    expect(col(clarifiedRow, 'created_at')).toBe('2024-05-01T00:00:00.000Z')
    expect(col(clarifiedRow, 'resolved_at')).toBe('2024-05-01T01:00:00.000Z')
    expect(col(clarifiedRow, 'resolution_minutes')).toBe('60')
    expect(col(clarifiedRow, 'status')).toBe('resolved')
    expect(col(clarifiedRow, 'triage_mode')).toBe('llm_auto')
    expect(col(clarifiedRow, 'reporter_name')).toBe('Budi Santoso')
    expect(col(clarifiedRow, 'location_unit')).toBe('Site Proyek Denpasar')
    expect(col(clarifiedRow, 'final_kategori')).toBe('software')
    expect(col(clarifiedRow, 'final_dampak')).toBe('Tinggi')
    expect(col(clarifiedRow, 'final_urgensi')).toBe('Tinggi')
    expect(col(clarifiedRow, 'final_prioritas')).toBe('P1')
    expect(col(clarifiedRow, 'is_corrected')).toBe('false')
    expect(col(clarifiedRow, 'jumlah_klarifikasi')).toBe('2')
    expect(col(clarifiedRow, 'first_kategori')).toBe('software')
    expect(col(clarifiedRow, 'first_dampak')).toBe('Sedang')
    expect(col(clarifiedRow, 'first_urgensi')).toBe('Sedang')
    expect(col(clarifiedRow, 'first_prioritas')).toBe('P3')
    expect(col(clarifiedRow, 'post_kategori')).toBe('software')
    expect(col(clarifiedRow, 'post_dampak')).toBe('Tinggi')
    expect(col(clarifiedRow, 'post_urgensi')).toBe('Tinggi')
    expect(col(clarifiedRow, 'post_prioritas')).toBe('P1')
    expect(col(clarifiedRow, 'ringkasan_masalah')).toBe(
      'AutoCAD gagal buka, proyek "Jembatan A" berhenti',
    )

    // Verifikasi tiket manual_fallback memiliki kolom kategori/snapshot kosong dan proteksi rumus
    const fallbackRow = dataRows.find(
      (row) => col(row, 'ticket_code') === code6,
    )
    expect(fallbackRow).toBeDefined()
    if (!fallbackRow) return

    expect(col(fallbackRow, 'triage_mode')).toBe('manual_fallback')
    expect(col(fallbackRow, 'final_kategori')).toBe('')
    expect(col(fallbackRow, 'final_dampak')).toBe('')
    expect(col(fallbackRow, 'final_urgensi')).toBe('')
    expect(col(fallbackRow, 'final_prioritas')).toBe('P3')
    expect(col(fallbackRow, 'first_kategori')).toBe('')
    expect(col(fallbackRow, 'post_kategori')).toBe('')
    expect(col(fallbackRow, 'ringkasan_masalah')).toBe(
      `'=FORMULA_TEST laporan manual akhir bulan`,
    )
  })
})
