import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '#/db'
import {
  telegramReporters,
  ticketCorrections,
  tickets,
  triageSessions,
  triageSnapshots,
  user,
} from '#/db/schema'
import {
  canTransitionTicketStatus,
  TICKET_STATUS_LABELS,
  ticketStatusSchema,
  triageModeSchema,
  type TicketStatus,
  type TriageMessageTurn,
  type TriageMode,
  type TriageSnapshotStage,
  type UserRole,
} from '#/domain/ticket'
import {
  computeItilPriority,
  impactLevelSchema,
  PRIORITY_SORT_WEIGHT,
  priorityLevelSchema,
  ticketCategorySchema,
  urgencyLevelSchema,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '#/domain/triage'
import { logger } from '#/lib/logger'

// ============================================================================
// Skema Validasi & Galat Domain Layanan Tiket
// ============================================================================

export type TicketServiceErrorCode =
  | 'NOT_FOUND'
  | 'INVALID_TRANSITION'
  | 'INVALID_ASSIGNEE'

export class TicketServiceError extends Error {
  readonly code: TicketServiceErrorCode

  constructor(code: TicketServiceErrorCode, message: string) {
    super(message)
    this.name = 'TicketServiceError'
    this.code = code
  }
}

export const ticketListFilterSchema = z.object({
  status: ticketStatusSchema.optional(),
  prioritas: priorityLevelSchema.optional(),
  kategori: ticketCategorySchema.optional(),
  triageMode: triageModeSchema.optional(),
  search: z.string().trim().max(120).optional(),
})

export type TicketListFilters = z.infer<typeof ticketListFilterSchema>

export const correctTicketTriageSchema = z.object({
  ticketId: z.uuid('ID tiket tidak valid.'),
  kategori: ticketCategorySchema,
  dampak: impactLevelSchema,
  urgensi: urgencyLevelSchema,
  catatanKoreksi: z
    .string()
    .trim()
    .min(1, 'Catatan koreksi wajib diisi.')
    .max(1000, 'Catatan koreksi maksimal 1000 karakter.'),
  actorUserId: z.string().trim().min(1, 'ID petugas tidak valid.'),
})

export type CorrectTicketTriageInput = z.infer<typeof correctTicketTriageSchema>

export const updateTicketStatusSchema = z.object({
  ticketId: z.uuid('ID tiket tidak valid.'),
  status: ticketStatusSchema,
  catatanPenyelesaian: z
    .string()
    .trim()
    .max(2000, 'Catatan penyelesaian maksimal 2000 karakter.')
    .nullable()
    .optional(),
  assignedToId: z
    .string()
    .trim()
    .min(1, 'ID petugas tidak valid.')
    .nullable()
    .optional(),
  actorUserId: z.string().trim().min(1, 'ID petugas tidak valid.'),
})

export type UpdateTicketStatusInput = z.infer<typeof updateTicketStatusSchema>

// ============================================================================
// Tipe Keluaran Layanan Tiket
// ============================================================================

export interface TicketReporterSummary {
  id: string
  fullName: string
  locationUnit: string
  telegramUsername: string | null
  telegramChatId: string
}

export interface TicketStaffSummary {
  id: string
  name: string
  email: string
  role: UserRole
}

export interface TicketListItem {
  id: string
  ticketCode: string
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
  updatedAt: Date
  reporter: TicketReporterSummary
  assignedTo: TicketStaffSummary | null
}

export interface TicketQueueSummary {
  total: number
  open: number
  inProgress: number
  p1Open: number
  manualFallback: number
}

export interface ListTicketsResult {
  items: TicketListItem[]
  summary: TicketQueueSummary
}

export interface TicketSnapshotItem {
  id: string
  stage: TriageSnapshotStage
  roundNumber: number
  modelName: string
  kategori: TicketCategory
  dampak: ImpactLevel
  urgensi: UrgencyLevel
  prioritas: PriorityLevel
  butuhKlarifikasi: boolean
  pertanyaanKlarifikasi: string | null
  ringkasanMasalah: string
  alasanSingkat: string
  latencyMs: number | null
  createdAt: Date
}

export interface TicketCorrectionAuditItem {
  id: string
  oldKategori: TicketCategory | null
  newKategori: TicketCategory | null
  oldDampak: ImpactLevel | null
  newDampak: ImpactLevel | null
  oldUrgensi: UrgencyLevel | null
  newUrgensi: UrgencyLevel | null
  oldPrioritas: PriorityLevel
  newPrioritas: PriorityLevel
  catatanKoreksi: string
  createdAt: Date
  correctedBy: {
    id: string
    name: string
    email: string
  }
}

export interface TicketDetailRecord {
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
  alasanTriase: string | null
  pesanAwal: string
  transkripLengkap: string
  jumlahKlarifikasi: number
  catatanPenyelesaian: string | null
  isCorrected: boolean
  createdAt: Date
  inProgressAt: Date | null
  resolvedAt: Date | null
  cancelledAt: Date | null
  updatedAt: Date
}

export interface TicketDetailResult {
  ticket: TicketDetailRecord
  reporter: TicketReporterSummary
  assignedTo: TicketStaffSummary | null
  conversationMessages: TriageMessageTurn[]
  triageSnapshots: TicketSnapshotItem[]
  ticketCorrections: TicketCorrectionAuditItem[]
  staffOptions: TicketStaffSummary[]
}

export type TicketRecord = typeof tickets.$inferSelect
export type TicketCorrectionRecord = typeof ticketCorrections.$inferSelect

export interface CorrectTicketTriageResult {
  ticket: TicketRecord
  correction: TicketCorrectionRecord
}

export interface UpdateTicketStatusResult {
  ticket: TicketRecord
  oldStatus: TicketStatus
  newStatus: TicketStatus
  statusChanged: boolean
  telegramChatId: string
}

// ============================================================================
// Helper Internal
// ============================================================================

const uuidCheckSchema = z.uuid()

/**
 * Mengamankan karakter wildcard LIKE/ILIKE agar input pencarian pengguna
 * tidak diinterpretasikan sebagai pola wildcard PostgreSQL.
 */
function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (match) => `\\${match}`)
}

function buildPrioritySortOrder() {
  return sql<number>`CASE ${tickets.prioritas}
    WHEN 'P1' THEN ${PRIORITY_SORT_WEIGHT.P1}
    WHEN 'P2' THEN ${PRIORITY_SORT_WEIGHT.P2}
    WHEN 'P3' THEN ${PRIORITY_SORT_WEIGHT.P3}
    WHEN 'P4' THEN ${PRIORITY_SORT_WEIGHT.P4}
    ELSE 99
  END`
}

// ============================================================================
// Query & Mutasi Layanan Tiket
// ============================================================================

/**
 * Mengambil daftar antrean tiket terurut berdasarkan prioritas ITIL 4 (P1 -> P4)
 * lalu waktu masuk terbaru, disertai ringkasan metrik KPI antrean global.
 */
export async function listTickets(
  db: Database,
  rawFilters: TicketListFilters = {},
): Promise<ListTicketsResult> {
  const filters = ticketListFilterSchema.parse(rawFilters)
  const conditions: SQL[] = []

  if (filters.status) {
    conditions.push(eq(tickets.status, filters.status))
  }
  if (filters.prioritas) {
    conditions.push(eq(tickets.prioritas, filters.prioritas))
  }
  if (filters.kategori) {
    conditions.push(eq(tickets.kategori, filters.kategori))
  }
  if (filters.triageMode) {
    conditions.push(eq(tickets.triageMode, filters.triageMode))
  }
  if (filters.search && filters.search.length > 0) {
    const pattern = `%${escapeLikePattern(filters.search)}%`
    const searchCondition = or(
      ilike(tickets.ticketCode, pattern),
      ilike(tickets.ringkasanMasalah, pattern),
      ilike(telegramReporters.fullName, pattern),
      ilike(telegramReporters.locationUnit, pattern),
    )
    if (searchCondition) {
      conditions.push(searchCondition)
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined
  const priorityOrder = buildPrioritySortOrder()

  const [rows, summaryRows] = await Promise.all([
    db
      .select({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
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
        updatedAt: tickets.updatedAt,
        reporterId: telegramReporters.id,
        reporterFullName: telegramReporters.fullName,
        reporterLocationUnit: telegramReporters.locationUnit,
        reporterTelegramUsername: telegramReporters.telegramUsername,
        reporterTelegramChatId: telegramReporters.telegramChatId,
        assignedUserId: user.id,
        assignedUserName: user.name,
        assignedUserEmail: user.email,
        assignedUserRole: user.role,
      })
      .from(tickets)
      .innerJoin(telegramReporters, eq(tickets.reporterId, telegramReporters.id))
      .leftJoin(user, eq(tickets.assignedToId, user.id))
      .where(whereClause)
      .orderBy(asc(priorityOrder), desc(tickets.createdAt)),

    db
      .select({
        total: sql<number>`count(*)::int`,
        open: sql<number>`count(*) filter (where ${tickets.status} = 'open')::int`,
        inProgress: sql<number>`count(*) filter (where ${tickets.status} = 'in_progress')::int`,
        p1Open: sql<number>`count(*) filter (where ${tickets.prioritas} = 'P1' and ${tickets.status} in ('open', 'in_progress'))::int`,
        // Menghitung tiket fallback manual aktif yang belum dilengkapi label triasenya oleh staf IT
        manualFallback: sql<number>`count(*) filter (where ${tickets.triageMode} = 'manual_fallback' and ${tickets.isCorrected} = false and ${tickets.status} in ('open', 'in_progress'))::int`,
      })
      .from(tickets),
  ])

  const items: TicketListItem[] = rows.map((row) => ({
    id: row.id,
    ticketCode: row.ticketCode,
    status: row.status,
    triageMode: row.triageMode,
    kategori: row.kategori,
    dampak: row.dampak,
    urgensi: row.urgensi,
    prioritas: row.prioritas,
    ringkasanMasalah: row.ringkasanMasalah,
    jumlahKlarifikasi: row.jumlahKlarifikasi,
    isCorrected: row.isCorrected,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reporter: {
      id: row.reporterId,
      fullName: row.reporterFullName,
      locationUnit: row.reporterLocationUnit,
      telegramUsername: row.reporterTelegramUsername,
      telegramChatId: row.reporterTelegramChatId,
    },
    assignedTo:
      row.assignedUserId &&
      row.assignedUserName &&
      row.assignedUserEmail &&
      row.assignedUserRole
        ? {
            id: row.assignedUserId,
            name: row.assignedUserName,
            email: row.assignedUserEmail,
            role: row.assignedUserRole,
          }
        : null,
  }))

  const rawSummary = summaryRows[0]
  const summary: TicketQueueSummary = {
    total: rawSummary?.total ?? 0,
    open: rawSummary?.open ?? 0,
    inProgress: rawSummary?.inProgress ?? 0,
    p1Open: rawSummary?.p1Open ?? 0,
    manualFallback: rawSummary?.manualFallback ?? 0,
  }

  return { items, summary }
}

/**
 * Mengambil rincian lengkap satu tiket beserta pelapor, petugas tertugas,
 * riwayat percakapan Telegram, snapshot triase berpasangan, audit koreksi,
 * dan daftar staf IT aktif untuk pilihan penugasan.
 */
export async function getTicketDetail(
  db: Database,
  ticketId: string,
): Promise<TicketDetailResult | null> {
  // Validasi format UUID lebih awal agar parameter URL tidak memicu galat sintaks PostgreSQL
  if (!uuidCheckSchema.safeParse(ticketId).success) {
    return null
  }

  const [row] = await db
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
      alasanTriase: tickets.alasanTriase,
      pesanAwal: tickets.pesanAwal,
      transkripLengkap: tickets.transkripLengkap,
      jumlahKlarifikasi: tickets.jumlahKlarifikasi,
      catatanPenyelesaian: tickets.catatanPenyelesaian,
      isCorrected: tickets.isCorrected,
      createdAt: tickets.createdAt,
      inProgressAt: tickets.inProgressAt,
      resolvedAt: tickets.resolvedAt,
      cancelledAt: tickets.cancelledAt,
      updatedAt: tickets.updatedAt,
      reporterId: telegramReporters.id,
      reporterFullName: telegramReporters.fullName,
      reporterLocationUnit: telegramReporters.locationUnit,
      reporterTelegramUsername: telegramReporters.telegramUsername,
      reporterTelegramChatId: telegramReporters.telegramChatId,
      assignedUserId: user.id,
      assignedUserName: user.name,
      assignedUserEmail: user.email,
      assignedUserRole: user.role,
      conversationMessages: triageSessions.conversationMessages,
    })
    .from(tickets)
    .innerJoin(telegramReporters, eq(tickets.reporterId, telegramReporters.id))
    .leftJoin(user, eq(tickets.assignedToId, user.id))
    .leftJoin(triageSessions, eq(tickets.sessionId, triageSessions.id))
    .where(eq(tickets.id, ticketId))
    .limit(1)

  if (!row) {
    return null
  }

  const snapshotWhere = row.sessionId
    ? or(
        eq(triageSnapshots.ticketId, row.id),
        eq(triageSnapshots.sessionId, row.sessionId),
      )
    : eq(triageSnapshots.ticketId, row.id)

  const [snapshotRows, correctionRows, staffRows] = await Promise.all([
    db
      .select({
        id: triageSnapshots.id,
        stage: triageSnapshots.stage,
        roundNumber: triageSnapshots.roundNumber,
        modelName: triageSnapshots.modelName,
        kategori: triageSnapshots.kategori,
        dampak: triageSnapshots.dampak,
        urgensi: triageSnapshots.urgensi,
        prioritas: triageSnapshots.prioritas,
        butuhKlarifikasi: triageSnapshots.butuhKlarifikasi,
        pertanyaanKlarifikasi: triageSnapshots.pertanyaanKlarifikasi,
        ringkasanMasalah: triageSnapshots.ringkasanMasalah,
        alasanSingkat: triageSnapshots.alasanSingkat,
        latencyMs: triageSnapshots.latencyMs,
        createdAt: triageSnapshots.createdAt,
      })
      .from(triageSnapshots)
      .where(snapshotWhere)
      .orderBy(asc(triageSnapshots.roundNumber), asc(triageSnapshots.createdAt)),

    db
      .select({
        id: ticketCorrections.id,
        oldKategori: ticketCorrections.oldKategori,
        newKategori: ticketCorrections.newKategori,
        oldDampak: ticketCorrections.oldDampak,
        newDampak: ticketCorrections.newDampak,
        oldUrgensi: ticketCorrections.oldUrgensi,
        newUrgensi: ticketCorrections.newUrgensi,
        oldPrioritas: ticketCorrections.oldPrioritas,
        newPrioritas: ticketCorrections.newPrioritas,
        catatanKoreksi: ticketCorrections.catatanKoreksi,
        createdAt: ticketCorrections.createdAt,
        correctedById: user.id,
        correctedByName: user.name,
        correctedByEmail: user.email,
      })
      .from(ticketCorrections)
      .innerJoin(user, eq(ticketCorrections.correctedById, user.id))
      .where(eq(ticketCorrections.ticketId, row.id))
      .orderBy(desc(ticketCorrections.createdAt)),

    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      })
      .from(user)
      .where(
        and(
          eq(user.isActive, true),
          inArray(user.role, ['it_support', 'manager_it']),
        ),
      )
      .orderBy(asc(user.name)),
  ])

  const conversationMessages: TriageMessageTurn[] = Array.isArray(
    row.conversationMessages,
  )
    ? row.conversationMessages
    : []

  return {
    ticket: {
      id: row.id,
      ticketCode: row.ticketCode,
      sessionId: row.sessionId,
      status: row.status,
      triageMode: row.triageMode,
      kategori: row.kategori,
      dampak: row.dampak,
      urgensi: row.urgensi,
      prioritas: row.prioritas,
      ringkasanMasalah: row.ringkasanMasalah,
      alasanTriase: row.alasanTriase,
      pesanAwal: row.pesanAwal,
      transkripLengkap: row.transkripLengkap,
      jumlahKlarifikasi: row.jumlahKlarifikasi,
      catatanPenyelesaian: row.catatanPenyelesaian,
      isCorrected: row.isCorrected,
      createdAt: row.createdAt,
      inProgressAt: row.inProgressAt,
      resolvedAt: row.resolvedAt,
      cancelledAt: row.cancelledAt,
      updatedAt: row.updatedAt,
    },
    reporter: {
      id: row.reporterId,
      fullName: row.reporterFullName,
      locationUnit: row.reporterLocationUnit,
      telegramUsername: row.reporterTelegramUsername,
      telegramChatId: row.reporterTelegramChatId,
    },
    assignedTo:
      row.assignedUserId &&
      row.assignedUserName &&
      row.assignedUserEmail &&
      row.assignedUserRole
        ? {
            id: row.assignedUserId,
            name: row.assignedUserName,
            email: row.assignedUserEmail,
            role: row.assignedUserRole,
          }
        : null,
    conversationMessages,
    triageSnapshots: snapshotRows,
    ticketCorrections: correctionRows.map((item) => ({
      id: item.id,
      oldKategori: item.oldKategori,
      newKategori: item.newKategori,
      oldDampak: item.oldDampak,
      newDampak: item.newDampak,
      oldUrgensi: item.oldUrgensi,
      newUrgensi: item.newUrgensi,
      oldPrioritas: item.oldPrioritas,
      newPrioritas: item.newPrioritas,
      catatanKoreksi: item.catatanKoreksi,
      createdAt: item.createdAt,
      correctedBy: {
        id: item.correctedById,
        name: item.correctedByName,
        email: item.correctedByEmail,
      },
    })),
    staffOptions: staffRows,
  }
}

/**
 * Mengoreksi hasil triase tiket, menghitung ulang prioritas ITIL 4 secara deterministik,
 * menandai tiket telah dikoreksi, dan mencatat jejak audit secara atomik dalam transaksi.
 */
export async function correctTicketTriage(
  db: Database,
  rawInput: CorrectTicketTriageInput,
): Promise<CorrectTicketTriageResult> {
  const input = correctTicketTriageSchema.parse(rawInput)
  const newPrioritas = computeItilPriority(input.dampak, input.urgensi)
  const now = new Date()

  const result = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.id, input.ticketId))
      .limit(1)

    if (!current) {
      throw new TicketServiceError('NOT_FOUND', 'Tiket tidak ditemukan.')
    }

    const [correction] = await tx
      .insert(ticketCorrections)
      .values({
        ticketId: current.id,
        correctedById: input.actorUserId,
        oldKategori: current.kategori,
        newKategori: input.kategori,
        oldDampak: current.dampak,
        newDampak: input.dampak,
        oldUrgensi: current.urgensi,
        newUrgensi: input.urgensi,
        oldPrioritas: current.prioritas,
        newPrioritas,
        catatanKoreksi: input.catatanKoreksi,
        createdAt: now,
      })
      .returning()

    const [updatedTicket] = await tx
      .update(tickets)
      .set({
        kategori: input.kategori,
        dampak: input.dampak,
        urgensi: input.urgensi,
        prioritas: newPrioritas,
        isCorrected: true,
        updatedAt: now,
      })
      .where(eq(tickets.id, current.id))
      .returning()

    if (!correction || !updatedTicket) {
      throw new Error('Gagal menyimpan koreksi triase tiket.')
    }

    return { ticket: updatedTicket, correction }
  })

  logger.info(
    {
      ticketId: result.ticket.id,
      ticketCode: result.ticket.ticketCode,
      oldPrioritas: result.correction.oldPrioritas,
      newPrioritas: result.correction.newPrioritas,
      actorUserId: input.actorUserId,
    },
    'Ticket triage corrected by staff',
  )

  return result
}

/**
 * Memperbarui status siklus hidup, petugas tertugas, dan catatan penyelesaian tiket
 * dengan validasi transisi status serta pengisian timestamp siklus hidup otomatis.
 */
export async function updateTicketStatus(
  db: Database,
  rawInput: UpdateTicketStatusInput,
): Promise<UpdateTicketStatusResult> {
  const input = updateTicketStatusSchema.parse(rawInput)
  const now = new Date()

  const result = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({
        id: tickets.id,
        ticketCode: tickets.ticketCode,
        status: tickets.status,
        assignedToId: tickets.assignedToId,
        catatanPenyelesaian: tickets.catatanPenyelesaian,
        inProgressAt: tickets.inProgressAt,
        resolvedAt: tickets.resolvedAt,
        cancelledAt: tickets.cancelledAt,
        telegramChatId: telegramReporters.telegramChatId,
      })
      .from(tickets)
      .innerJoin(telegramReporters, eq(tickets.reporterId, telegramReporters.id))
      .where(eq(tickets.id, input.ticketId))
      .limit(1)

    if (!current) {
      throw new TicketServiceError('NOT_FOUND', 'Tiket tidak ditemukan.')
    }

    if (!canTransitionTicketStatus(current.status, input.status)) {
      throw new TicketServiceError(
        'INVALID_TRANSITION',
        `Transisi status dari "${TICKET_STATUS_LABELS[current.status]}" ke "${TICKET_STATUS_LABELS[input.status]}" tidak diperbolehkan.`,
      )
    }

    let nextAssignedToId = current.assignedToId
    if (input.assignedToId !== undefined) {
      if (input.assignedToId === null) {
        nextAssignedToId = null
      } else {
        const [assignee] = await tx
          .select({ id: user.id })
          .from(user)
          .where(
            and(
              eq(user.id, input.assignedToId),
              eq(user.isActive, true),
              inArray(user.role, ['it_support', 'manager_it']),
            ),
          )
          .limit(1)

        if (!assignee) {
          throw new TicketServiceError(
            'INVALID_ASSIGNEE',
            'Petugas IT yang dipilih tidak ditemukan atau sudah dinonaktifkan.',
          )
        }
        nextAssignedToId = assignee.id
      }
    }

    const nextCatatanPenyelesaian =
      input.catatanPenyelesaian === undefined
        ? current.catatanPenyelesaian
        : input.catatanPenyelesaian && input.catatanPenyelesaian.length > 0
          ? input.catatanPenyelesaian
          : null

    const statusChanged = current.status !== input.status

    // Kelola timestamp siklus hidup sesuai status tujuan; kosongkan timestamp selesai/batal bila dibuka kembali
    let nextInProgressAt = current.inProgressAt
    let nextResolvedAt = current.resolvedAt
    let nextCancelledAt = current.cancelledAt

    if (input.status === 'in_progress') {
      nextInProgressAt = current.inProgressAt ?? now
      if (current.status === 'resolved') {
        nextResolvedAt = null
      }
    } else if (input.status === 'resolved') {
      nextResolvedAt = statusChanged || !current.resolvedAt ? now : current.resolvedAt
    } else if (input.status === 'cancelled') {
      nextCancelledAt =
        statusChanged || !current.cancelledAt ? now : current.cancelledAt
    } else if (input.status === 'open') {
      if (current.status === 'cancelled') {
        nextCancelledAt = null
      }
    }

    const [updatedTicket] = await tx
      .update(tickets)
      .set({
        status: input.status,
        assignedToId: nextAssignedToId,
        catatanPenyelesaian: nextCatatanPenyelesaian,
        inProgressAt: nextInProgressAt,
        resolvedAt: nextResolvedAt,
        cancelledAt: nextCancelledAt,
        updatedAt: now,
      })
      .where(eq(tickets.id, current.id))
      .returning()

    if (!updatedTicket) {
      throw new Error('Gagal memperbarui status tiket.')
    }

    return {
      ticket: updatedTicket,
      oldStatus: current.status,
      newStatus: updatedTicket.status,
      statusChanged,
      telegramChatId: current.telegramChatId,
    }
  })

  logger.info(
    {
      ticketId: result.ticket.id,
      ticketCode: result.ticket.ticketCode,
      oldStatus: result.oldStatus,
      newStatus: result.newStatus,
      statusChanged: result.statusChanged,
      actorUserId: input.actorUserId,
    },
    'Ticket status updated by staff',
  )

  return result
}
