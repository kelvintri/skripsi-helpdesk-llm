import { z } from 'zod'

/**
 * Lima kategori operasional saling lepas (Proposal Bab III, Tabel 3.2).
 */
export const TICKET_CATEGORIES = [
  'software',
  'hardware',
  'jaringan',
  'akun',
  'printer',
] as const

export type TicketCategory = (typeof TICKET_CATEGORIES)[number]

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  software: 'Software',
  hardware: 'Hardware',
  jaringan: 'Jaringan',
  akun: 'Akun',
  printer: 'Printer',
}

/**
 * Skala ordinal Dampak & Urgensi ITIL 4 (Proposal Bab III, Tabel 3.3).
 */
export const IMPACT_LEVELS = ['Rendah', 'Sedang', 'Tinggi'] as const
export type ImpactLevel = (typeof IMPACT_LEVELS)[number]

export const URGENCY_LEVELS = ['Rendah', 'Sedang', 'Tinggi'] as const
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number]

/**
 * Empat level prioritas ITIL 4 (Proposal Bab II, Tabel 2.2).
 */
export const PRIORITY_LEVELS = ['P1', 'P2', 'P3', 'P4'] as const
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number]

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  P1: 'P1 — Kritis',
  P2: 'P2 — Tinggi',
  P3: 'P3 — Sedang',
  P4: 'P4 — Rendah',
}

/** Urutan numerik untuk pengurutan antrean (P1 paling mendesak = 1). */
export const PRIORITY_SORT_WEIGHT: Record<PriorityLevel, number> = {
  P1: 1,
  P2: 2,
  P3: 3,
  P4: 4,
}

/** Batas maksimal pertanyaan klarifikasi per sesi percakapan Telegram (Bab III, Subbab 3.5.1). */
export const MAX_CLARIFICATION_ROUNDS = 2

/** Prioritas sementara saat fallback manual akibat galat Gemini API (HANDOFF #6 / BB-12). */
export const MANUAL_FALLBACK_PRIORITY: PriorityLevel = 'P3'

/**
 * Matriks Dampak x Urgensi ITIL 4 (Proposal Bab II, Tabel 2.2).
 * Dihitung secara deterministik di sisi server, tidak pernah didelegasikan ke LLM.
 */
const ITIL_PRIORITY_MATRIX: Record<
  ImpactLevel,
  Record<UrgencyLevel, PriorityLevel>
> = {
  Tinggi: {
    Tinggi: 'P1',
    Sedang: 'P2',
    Rendah: 'P3',
  },
  Sedang: {
    Tinggi: 'P2',
    Sedang: 'P3',
    Rendah: 'P4',
  },
  Rendah: {
    Tinggi: 'P3',
    Sedang: 'P4',
    Rendah: 'P4',
  },
}

export function computeItilPriority(
  dampak: ImpactLevel,
  urgensi: UrgencyLevel,
): PriorityLevel {
  return ITIL_PRIORITY_MATRIX[dampak][urgensi]
}

export const ticketCategorySchema = z.enum(TICKET_CATEGORIES)
export const impactLevelSchema = z.enum(IMPACT_LEVELS)
export const urgencyLevelSchema = z.enum(URGENCY_LEVELS)
export const priorityLevelSchema = z.enum(PRIORITY_LEVELS)

/**
 * Skema validasi sisi server untuk keluaran terstruktur JSON 7 bidang Gemini API
 * (Proposal Bab III, Tabel 3.4).
 */
export const llmTriageOutputSchema = z
  .object({
    kategori: ticketCategorySchema,
    dampak: impactLevelSchema,
    urgensi: urgencyLevelSchema,
    butuh_klarifikasi: z.boolean(),
    pertanyaan_klarifikasi: z
      .string()
      .trim()
      .min(1, 'pertanyaan_klarifikasi tidak boleh string kosong')
      .max(200, 'pertanyaan_klarifikasi maksimal 200 karakter')
      .nullable(),
    ringkasan_masalah: z
      .string()
      .trim()
      .min(1, 'ringkasan_masalah wajib diisi')
      .max(160, 'ringkasan_masalah maksimal 160 karakter'),
    alasan_singkat: z
      .string()
      .trim()
      .min(1, 'alasan_singkat wajib diisi')
      .max(240, 'alasan_singkat maksimal 240 karakter'),
  })
  .superRefine((data, ctx) => {
    if (data.butuh_klarifikasi && data.pertanyaan_klarifikasi === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['pertanyaan_klarifikasi'],
        message:
          'pertanyaan_klarifikasi wajib diisi ketika butuh_klarifikasi bernilai true',
      })
    }
    if (!data.butuh_klarifikasi && data.pertanyaan_klarifikasi !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['pertanyaan_klarifikasi'],
        message:
          'pertanyaan_klarifikasi harus null ketika butuh_klarifikasi bernilai false',
      })
    }
  })

export type LlmTriageOutput = z.infer<typeof llmTriageOutputSchema>

export interface ServerTriageDecision {
  kategori: TicketCategory
  dampak: ImpactLevel
  urgensi: UrgencyLevel
  prioritas: PriorityLevel
  ringkasanMasalah: string
  alasanSingkat: string
  /** Keputusan akhir server: false apabila batas klarifikasi (2 putaran) sudah tercapai. */
  shouldAskClarification: boolean
  /** Menandakan apakah server memaksa penutupan klarifikasi karena mencapai batas maksimal. */
  clarificationCappedByServer: boolean
  pertanyaanKlarifikasi: string | null
}

/**
 * Validasi keluaran mentah LLM dan terapkan kebijakan deterministik sisi server:
 * 1) Validasi ketat 7 bidang (Tabel 3.4),
 * 2) Hitung prioritas P1–P4 melalui matriks ITIL 4 (Tabel 2.2),
 * 3) Paksa penutupan klarifikasi jika jumlah putaran telah mencapai MAX_CLARIFICATION_ROUNDS.
 */
export function evaluateServerTriagePolicy(
  rawLlmOutput: unknown,
  currentClarificationCount: number,
): ServerTriageDecision {
  if (!Number.isInteger(currentClarificationCount) || currentClarificationCount < 0) {
    throw new RangeError('currentClarificationCount harus bilangan bulat >= 0')
  }

  const parsed = llmTriageOutputSchema.parse(rawLlmOutput)
  const prioritas = computeItilPriority(parsed.dampak, parsed.urgensi)
  const reachedCap = currentClarificationCount >= MAX_CLARIFICATION_ROUNDS
  const shouldAskClarification = parsed.butuh_klarifikasi && !reachedCap
  const clarificationCappedByServer = parsed.butuh_klarifikasi && reachedCap

  return {
    kategori: parsed.kategori,
    dampak: parsed.dampak,
    urgensi: parsed.urgensi,
    prioritas,
    ringkasanMasalah: parsed.ringkasan_masalah,
    alasanSingkat: parsed.alasan_singkat,
    shouldAskClarification,
    clarificationCappedByServer,
    pertanyaanKlarifikasi: shouldAskClarification
      ? parsed.pertanyaan_klarifikasi
      : null,
  }
}
