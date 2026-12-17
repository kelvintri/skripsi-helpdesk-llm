import { z } from 'zod'

/** Peran pengguna dasbor web (HANDOFF #4). */
export const USER_ROLES = ['it_support', 'manager_it'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  it_support: 'IT Support',
  manager_it: 'Kabag / Manager IT',
}

/** Empat status siklus hidup tiket (HANDOFF #7). */
export const TICKET_STATUSES = [
  'open',
  'in_progress',
  'resolved',
  'cancelled',
] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'Terbuka',
  in_progress: 'Diproses',
  resolved: 'Selesai',
  cancelled: 'Dibatalkan',
}

/** Mode penetapan triase tiket (HANDOFF #6). */
export const TRIAGE_MODES = ['llm_auto', 'manual_fallback'] as const
export type TriageMode = (typeof TRIAGE_MODES)[number]

export const TRIAGE_MODE_LABELS: Record<TriageMode, string> = {
  llm_auto: 'Triase LLM',
  manual_fallback: 'Triase Manual (Fallback)',
}

/** Tahap perekaman snapshot triase untuk perbandingan berpasangan (Bab III Subbab 3.6.2). */
export const TRIAGE_SNAPSHOT_STAGES = [
  'first_message',
  'post_clarification',
] as const
export type TriageSnapshotStage = (typeof TRIAGE_SNAPSHOT_STAGES)[number]

/** Mode undangan aktivasi Telegram pelapor (HANDOFF #3). */
export const INVITATION_MODES = ['single_user', 'location_shared'] as const
export type InvitationMode = (typeof INVITATION_MODES)[number]

/** Status sesi state machine percakapan Telegram Bot. */
export const TRIAGE_SESSION_STATUSES = [
  'collecting',
  'awaiting_clarification',
  'awaiting_confirmation',
  'awaiting_additional_note',
  'manual_fallback_confirmation',
  'completed',
  'cancelled',
] as const
export type TriageSessionStatus = (typeof TRIAGE_SESSION_STATUSES)[number]

/** Status onboarding pelapor Telegram. */
export const REPORTER_ONBOARDING_STATES = ['awaiting_name', 'active'] as const
export type ReporterOnboardingState = (typeof REPORTER_ONBOARDING_STATES)[number]

export const userRoleSchema = z.enum(USER_ROLES)
export const ticketStatusSchema = z.enum(TICKET_STATUSES)
export const triageModeSchema = z.enum(TRIAGE_MODES)
export const invitationModeSchema = z.enum(INVITATION_MODES)

/** Struktur satu giliran pesan dalam riwayat sesi percakapan Telegram. */
export interface TriageMessageTurn {
  role: 'user' | 'assistant'
  text: string
  timestamp: string
  telegramMessageId?: number
}

/**
 * Format nomor tiket tahunan mudah baca: `TKT-YYYY-0001`.
 * Sequence >= 10000 tetap mempertahankan semua digit tanpa terpotong.
 */
export function formatTicketCode(year: number, sequenceNumber: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new RangeError(`Tahun tiket tidak valid: ${year}`)
  }
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new RangeError(`Nomor urut tiket harus bilangan bulat >= 1: ${sequenceNumber}`)
  }
  const padded = String(sequenceNumber).padStart(4, '0')
  return `TKT-${year}-${padded}`
}

/**
 * Validasi transisi status tiket operasional (open -> in_progress -> resolved, atau cancelled).
 */
const ALLOWED_STATUS_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  open: ['in_progress', 'resolved', 'cancelled'],
  in_progress: ['resolved', 'open', 'cancelled'],
  resolved: ['in_progress'],
  cancelled: ['open'],
}

export function canTransitionTicketStatus(
  from: TicketStatus,
  to: TicketStatus,
): boolean {
  if (from === to) return true
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to)
}
