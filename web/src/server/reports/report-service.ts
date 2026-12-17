import { and, asc, desc, eq, gte, inArray, lte, or } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '#/db'
import { telegramReporters, tickets, triageSnapshots } from '#/db/schema'
import type { TicketStatus, TriageMode } from '#/domain/ticket'
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  PRIORITY_LEVELS,
  TICKET_CATEGORIES,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '#/domain/triage'

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/

export const TICKETS_CSV_HEADERS = [
  'ticket_code',
  'created_at',
  'resolved_at',
  'resolution_minutes',
  'status',
  'triage_mode',
  'reporter_name',
  'location_unit',
  'final_kategori',
  'final_dampak',
  'final_urgensi',
  'final_prioritas',
  'is_corrected',
  'jumlah_klarifikasi',
  'first_kategori',
  'first_dampak',
  'first_urgensi',
  'first_prioritas',
  'post_kategori',
  'post_dampak',
  'post_urgensi',
  'post_prioritas',
  'ringkasan_masalah',
] as const

export class ReportValidationError extends Error {
  readonly status = 400

  constructor(message: string) {
    super(message)
    this.name = 'ReportValidationError'
  }
}

export const reportDateRangeInputSchema = z.object({
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
})

export type ReportDateRangeInput = z.infer<typeof reportDateRangeInputSchema>

export interface ReportDateRange {
  startDate: string | null
  endDate: string | null
  startAt: Date | null
  endAt: Date | null
}

export interface CategoryBreakdownItem {
  kategori: TicketCategory | 'unclassified'
  label: string
  count: number
  percentage: number
}

export interface PriorityBreakdownItem {
  prioritas: PriorityLevel
  label: string
  count: number
  percentage: number
}

export interface ReportTicketRow {
  id: string
  ticketCode: string
  createdAt: string
  reporterName: string
  locationUnit: string
  kategori: TicketCategory | null
  prioritas: PriorityLevel
  status: TicketStatus
  triageMode: TriageMode
  jumlahKlarifikasi: number
  isCorrected: boolean
  resolutionMinutes: number | null
}

export interface ServiceReportResult {
  range: {
    startDate: string | null
    endDate: string | null
  }
  totalTickets: number
  openCount: number
  inProgressCount: number
  resolvedCount: number
  cancelledCount: number
  manualFallbackCount: number
  correctedCount: number
  correctionRatePct: number
  avgClarificationRounds: number
  avgResolutionMinutes: number | null
  byCategory: CategoryBreakdownItem[]
  byPriority: PriorityBreakdownItem[]
  pairedClarificationCount: number
  pairedPriorityChangedCount: number
  recentTickets: ReportTicketRow[]
}

interface SnapshotSummary {
  kategori: TicketCategory
  dampak: ImpactLevel
  urgensi: UrgencyLevel
  prioritas: PriorityLevel
}

interface PairedSnapshots {
  first: SnapshotSummary | null
  post: SnapshotSummary | null
}

interface JoinedTicketRow {
  id: string
  ticketCode: string
  sessionId: string | null
  status: TicketStatus
  triageMode: TriageMode
  kategori: TicketCategory | null
  dampak: ImpactLevel | null
  urgensi: UrgencyLevel | null
  prioritas: PriorityLevel
  ringkasanMasalah: string
  jumlahKlarifikasi: number
  isCorrected: boolean
  createdAt: Date
  resolvedAt: Date | null
  reporterName: string
  locationUnit: string
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function toPercentage(count: number, total: number): number {
  if (total === 0) return 0
  return roundTo((count / total) * 100, 1)
}

function computeRawResolutionMinutes(
  status: TicketStatus,
  createdAt: Date,
  resolvedAt: Date | null,
): number | null {
  if (status !== 'resolved' || !resolvedAt) {
    return null
  }
  return Math.max(0, resolvedAt.getTime() - createdAt.getTime()) / 60_000
}

function computeResolutionMinutes(
  status: TicketStatus,
  createdAt: Date,
  resolvedAt: Date | null,
): number | null {
  const rawMinutes = computeRawResolutionMinutes(status, createdAt, resolvedAt)
  return rawMinutes === null ? null : roundTo(rawMinutes, 1)
}

function normalizeOptionalDateParam(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

/**
 * Mengurai tanggal YYYY-MM-DD menjadi batas UTC agar konsisten lintas zona waktu server.
 */
function parseIsoCalendarDate(raw: string, endOfDay: boolean): Date {
  const match = ISO_DATE_PATTERN.exec(raw)
  if (!match) {
    throw new ReportValidationError(
      `Format tanggal harus YYYY-MM-DD, diterima: "${raw}".`,
    )
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  const parsed = new Date(
    endOfDay
      ? Date.UTC(year, month - 1, day, 23, 59, 59, 999)
      : Date.UTC(year, month - 1, day, 0, 0, 0, 0),
  )

  // Pastikan kalender nyata (misalnya menolak 2026-02-30 yang otomatis bergeser oleh Date.UTC)
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new ReportValidationError(`Tanggal kalender tidak valid: "${raw}".`)
  }

  return parsed
}

export function parseReportDateRange(
  input: ReportDateRangeInput = {},
): ReportDateRange {
  const startDate = normalizeOptionalDateParam(input.startDate)
  const endDate = normalizeOptionalDateParam(input.endDate)

  const startAt = startDate ? parseIsoCalendarDate(startDate, false) : null
  const endAt = endDate ? parseIsoCalendarDate(endDate, true) : null

  if (startAt && endAt && startAt.getTime() > endAt.getTime()) {
    throw new ReportValidationError(
      'Tanggal mulai tidak boleh lebih besar dari tanggal akhir.',
    )
  }

  return {
    startDate,
    endDate,
    startAt,
    endAt,
  }
}

async function fetchTicketsWithSnapshots(
  db: Database,
  range: ReportDateRange,
): Promise<{
  rows: JoinedTicketRow[]
  snapshotsByTicketId: Map<string, PairedSnapshots>
}> {
  const conditions = []
  if (range.startAt) {
    conditions.push(gte(tickets.createdAt, range.startAt))
  }
  if (range.endAt) {
    conditions.push(lte(tickets.createdAt, range.endAt))
  }

  const baseQuery = db
    .select({
      id: tickets.id,
      ticketCode: tickets.ticketCode,
      sessionId: tickets.sessionId,
      status: tickets.status,
      triageMode: tickets.triageMode,
      kategori: tickets.kategori,
      dampak: tickets.dampak,
      urgensi: tickets.urgensi,
      prioritas: tickets.prioritas,
      ringkasanMasalah: tickets.ringkasanMasalah,
      jumlahKlarifikasi: tickets.jumlahKlarifikasi,
      isCorrected: tickets.isCorrected,
      createdAt: tickets.createdAt,
      resolvedAt: tickets.resolvedAt,
      reporterName: telegramReporters.fullName,
      locationUnit: telegramReporters.locationUnit,
    })
    .from(tickets)
    .innerJoin(telegramReporters, eq(tickets.reporterId, telegramReporters.id))

  const rows: JoinedTicketRow[] =
    conditions.length > 0
      ? await baseQuery
          .where(and(...conditions))
          .orderBy(desc(tickets.createdAt), desc(tickets.ticketCode))
      : await baseQuery.orderBy(desc(tickets.createdAt), desc(tickets.ticketCode))

  const snapshotsByTicketId = new Map<string, PairedSnapshots>()
  if (rows.length === 0) {
    return { rows, snapshotsByTicketId }
  }

  const ticketIds = rows.map((row) => row.id)
  const sessionToTicketId = new Map<string, string>()
  for (const row of rows) {
    if (row.sessionId) {
      sessionToTicketId.set(row.sessionId, row.id)
    }
  }
  const sessionIds = Array.from(sessionToTicketId.keys())

  // Cocokkan snapshot melalui ticketId maupun sessionId agar data historis tetap terbaca
  const snapshotFilter =
    sessionIds.length > 0
      ? or(
          inArray(triageSnapshots.ticketId, ticketIds),
          inArray(triageSnapshots.sessionId, sessionIds),
        )
      : inArray(triageSnapshots.ticketId, ticketIds)

  const snapshots = await db
    .select({
      ticketId: triageSnapshots.ticketId,
      sessionId: triageSnapshots.sessionId,
      stage: triageSnapshots.stage,
      roundNumber: triageSnapshots.roundNumber,
      kategori: triageSnapshots.kategori,
      dampak: triageSnapshots.dampak,
      urgensi: triageSnapshots.urgensi,
      prioritas: triageSnapshots.prioritas,
      createdAt: triageSnapshots.createdAt,
    })
    .from(triageSnapshots)
    .where(snapshotFilter)
    .orderBy(asc(triageSnapshots.roundNumber), asc(triageSnapshots.createdAt))

  for (const snap of snapshots) {
    const resolvedTicketId =
      snap.ticketId ?? sessionToTicketId.get(snap.sessionId) ?? null
    if (!resolvedTicketId) continue

    let pair = snapshotsByTicketId.get(resolvedTicketId)
    if (!pair) {
      pair = { first: null, post: null }
      snapshotsByTicketId.set(resolvedTicketId, pair)
    }

    const summary: SnapshotSummary = {
      kategori: snap.kategori,
      dampak: snap.dampak,
      urgensi: snap.urgensi,
      prioritas: snap.prioritas,
    }

    if (snap.stage === 'first_message') {
      // Ambil snapshot pesan pertama paling awal
      if (!pair.first) {
        pair.first = summary
      }
    } else {
      // Timpa terus karena urutan menaik, sehingga tersimpan snapshot pascaklarifikasi terbaru
      pair.post = summary
    }
  }

  return { rows, snapshotsByTicketId }
}

export async function getServiceReport(
  db: Database,
  range: ReportDateRange = parseReportDateRange({}),
): Promise<ServiceReportResult> {
  const { rows, snapshotsByTicketId } = await fetchTicketsWithSnapshots(
    db,
    range,
  )

  const totalTickets = rows.length
  let openCount = 0
  let inProgressCount = 0
  let resolvedCount = 0
  let cancelledCount = 0
  let manualFallbackCount = 0
  let correctedCount = 0
  let totalClarificationRounds = 0
  let totalResolutionMinutes = 0
  let resolvedWithDurationCount = 0
  let unclassifiedCategoryCount = 0
  let pairedClarificationCount = 0
  let pairedPriorityChangedCount = 0

  const categoryCounts: Record<TicketCategory, number> = {
    software: 0,
    hardware: 0,
    jaringan: 0,
    akun: 0,
    printer: 0,
  }

  const priorityCounts: Record<PriorityLevel, number> = {
    P1: 0,
    P2: 0,
    P3: 0,
    P4: 0,
  }

  const recentTickets: ReportTicketRow[] = []

  for (const row of rows) {
    switch (row.status) {
      case 'open':
        openCount += 1
        break
      case 'in_progress':
        inProgressCount += 1
        break
      case 'resolved':
        resolvedCount += 1
        break
      case 'cancelled':
        cancelledCount += 1
        break
    }

    if (row.triageMode === 'manual_fallback') {
      manualFallbackCount += 1
    }
    if (row.isCorrected) {
      correctedCount += 1
    }
    totalClarificationRounds += row.jumlahKlarifikasi

    if (row.kategori) {
      categoryCounts[row.kategori] += 1
    } else {
      unclassifiedCategoryCount += 1
    }

    priorityCounts[row.prioritas] += 1

    const rawResolutionMinutes = computeRawResolutionMinutes(
      row.status,
      row.createdAt,
      row.resolvedAt,
    )
    const resolutionMinutes =
      rawResolutionMinutes === null ? null : roundTo(rawResolutionMinutes, 1)
    if (rawResolutionMinutes !== null) {
      totalResolutionMinutes += rawResolutionMinutes
      resolvedWithDurationCount += 1
    }

    const pair = snapshotsByTicketId.get(row.id)
    if (pair?.first && pair.post) {
      pairedClarificationCount += 1
      if (pair.first.prioritas !== pair.post.prioritas) {
        pairedPriorityChangedCount += 1
      }
    }

    recentTickets.push({
      id: row.id,
      ticketCode: row.ticketCode,
      createdAt: row.createdAt.toISOString(),
      reporterName: row.reporterName,
      locationUnit: row.locationUnit,
      kategori: row.kategori,
      prioritas: row.prioritas,
      status: row.status,
      triageMode: row.triageMode,
      jumlahKlarifikasi: row.jumlahKlarifikasi,
      isCorrected: row.isCorrected,
      resolutionMinutes,
    })
  }

  const byCategory: CategoryBreakdownItem[] = TICKET_CATEGORIES.map(
    (kategori) => ({
      kategori,
      label: CATEGORY_LABELS[kategori],
      count: categoryCounts[kategori],
      percentage: toPercentage(categoryCounts[kategori], totalTickets),
    }),
  )

  if (unclassifiedCategoryCount > 0) {
    byCategory.push({
      kategori: 'unclassified',
      label: 'Belum Ditetapkan',
      count: unclassifiedCategoryCount,
      percentage: toPercentage(unclassifiedCategoryCount, totalTickets),
    })
  }

  const byPriority: PriorityBreakdownItem[] = PRIORITY_LEVELS.map(
    (prioritas) => ({
      prioritas,
      label: PRIORITY_LABELS[prioritas],
      count: priorityCounts[prioritas],
      percentage: toPercentage(priorityCounts[prioritas], totalTickets),
    }),
  )

  return {
    range: {
      startDate: range.startDate,
      endDate: range.endDate,
    },
    totalTickets,
    openCount,
    inProgressCount,
    resolvedCount,
    cancelledCount,
    manualFallbackCount,
    correctedCount,
    correctionRatePct: toPercentage(correctedCount, totalTickets),
    avgClarificationRounds:
      totalTickets === 0
        ? 0
        : roundTo(totalClarificationRounds / totalTickets, 2),
    avgResolutionMinutes:
      resolvedWithDurationCount === 0
        ? null
        : roundTo(totalResolutionMinutes / resolvedWithDurationCount, 1),
    byCategory,
    byPriority,
    pairedClarificationCount,
    pairedPriorityChangedCount,
    recentTickets,
  }
}

/**
 * Mengamankan sel CSV sesuai RFC 4180 sekaligus menetralkan karakter awal rumus
 * spreadsheet (=, +, -, @) tanpa mengubah kode tiket seperti TKT-2026-0001.
 */
export function escapeCsvCell(
  value: string | number | boolean | null | undefined,
): string {
  if (value === null || value === undefined) {
    return ''
  }

  let text = String(value)
  if (FORMULA_PREFIX_PATTERN.test(text)) {
    text = `'${text}`
  }

  if (
    text.includes(',') ||
    text.includes('"') ||
    text.includes('\n') ||
    text.includes('\r')
  ) {
    return `"${text.replace(/"/g, '""')}"`
  }

  return text
}

export async function buildTicketsCsv(
  db: Database,
  range: ReportDateRange = parseReportDateRange({}),
): Promise<string> {
  const { rows, snapshotsByTicketId } = await fetchTicketsWithSnapshots(
    db,
    range,
  )

  const lines: string[] = [TICKETS_CSV_HEADERS.join(',')]

  for (const row of rows) {
    const pair = snapshotsByTicketId.get(row.id)
    const first = pair?.first ?? null
    const post = pair?.post ?? null
    const resolutionMinutes = computeResolutionMinutes(
      row.status,
      row.createdAt,
      row.resolvedAt,
    )

    const cells = [
      row.ticketCode,
      row.createdAt.toISOString(),
      row.resolvedAt ? row.resolvedAt.toISOString() : '',
      resolutionMinutes,
      row.status,
      row.triageMode,
      row.reporterName,
      row.locationUnit,
      row.kategori,
      row.dampak,
      row.urgensi,
      row.prioritas,
      row.isCorrected,
      row.jumlahKlarifikasi,
      first?.kategori ?? '',
      first?.dampak ?? '',
      first?.urgensi ?? '',
      first?.prioritas ?? '',
      post?.kategori ?? '',
      post?.dampak ?? '',
      post?.urgensi ?? '',
      post?.prioritas ?? '',
      row.ringkasanMasalah,
    ]

    lines.push(cells.map((cell) => escapeCsvCell(cell)).join(','))
  }

  // Sertakan UTF-8 BOM agar Excel langsung membaca karakter Indonesia dengan benar
  return `\uFEFF${lines.join('\r\n')}`
}
