import { describe, expect, it } from 'vitest'

import {
  IMPACT_LEVELS,
  MANUAL_FALLBACK_PRIORITY,
  MAX_CLARIFICATION_ROUNDS,
  TICKET_CATEGORIES,
  URGENCY_LEVELS,
  computeItilPriority,
  evaluateServerTriagePolicy,
  llmTriageOutputSchema,
  type ImpactLevel,
  type PriorityLevel,
  type UrgencyLevel,
} from './triage'

describe('Matriks Prioritas ITIL 4 (Tabel 2.2)', () => {
  const expectedMatrix: Array<[ImpactLevel, UrgencyLevel, PriorityLevel]> = [
    ['Tinggi', 'Tinggi', 'P1'],
    ['Tinggi', 'Sedang', 'P2'],
    ['Tinggi', 'Rendah', 'P3'],
    ['Sedang', 'Tinggi', 'P2'],
    ['Sedang', 'Sedang', 'P3'],
    ['Sedang', 'Rendah', 'P4'],
    ['Rendah', 'Tinggi', 'P3'],
    ['Rendah', 'Sedang', 'P4'],
    ['Rendah', 'Rendah', 'P4'],
  ]

  it.each(expectedMatrix)(
    'Dampak=%s x Urgensi=%s -> %s',
    (dampak, urgensi, expected) => {
      expect(computeItilPriority(dampak, urgensi)).toBe(expected)
    },
  )

  it('mencakup seluruh 9 kombinasi penuh 3x3', () => {
    expect(expectedMatrix).toHaveLength(
      IMPACT_LEVELS.length * URGENCY_LEVELS.length,
    )
    expect(TICKET_CATEGORIES).toEqual([
      'software',
      'hardware',
      'jaringan',
      'akun',
      'printer',
    ])
    expect(MANUAL_FALLBACK_PRIORITY).toBe('P3')
  })
})

describe('Skema Zod 7 Bidang Keluaran LLM (Tabel 3.4)', () => {
  const validWithClarification = {
    kategori: 'software',
    dampak: 'Rendah',
    urgensi: 'Sedang',
    butuh_klarifikasi: true,
    pertanyaan_klarifikasi:
      'Apakah gangguan AutoCAD ini berdampak ke rekan lain dan ada tenggat hari ini?',
    ringkasan_masalah: 'Aplikasi AutoCAD pada laptop pelapor gagal dibuka.',
    alasan_singkat:
      'Gangguan aplikasi kerja pada satu pengguna; cakupan tim dan tenggat belum jelas.',
  }

  const validComplete = {
    kategori: 'jaringan',
    dampak: 'Tinggi',
    urgensi: 'Tinggi',
    butuh_klarifikasi: false,
    pertanyaan_klarifikasi: null,
    ringkasan_masalah: 'Koneksi internet utama site proyek terputus total.',
    alasan_singkat:
      'Seluruh tim site gagal mengakses data proyek menjelang pelaporan harian hari ini.',
  }

  it('meloloskan payload valid baik butuh klarifikasi maupun sudah lengkap', () => {
    expect(llmTriageOutputSchema.safeParse(validWithClarification).success).toBe(
      true,
    )
    expect(llmTriageOutputSchema.safeParse(validComplete).success).toBe(true)
  })

  it('menolak nilai enum di luar rubrik operasional', () => {
    expect(
      llmTriageOutputSchema.safeParse({
        ...validComplete,
        kategori: 'keamanan',
      }).success,
    ).toBe(false)

    expect(
      llmTriageOutputSchema.safeParse({
        ...validComplete,
        dampak: 'Kritis',
      }).success,
    ).toBe(false)

    expect(
      llmTriageOutputSchema.safeParse({
        ...validComplete,
        urgensi: 'Normal',
      }).success,
    ).toBe(false)
  })

  it('menolak ketidakkonsistenan antara butuh_klarifikasi dan pertanyaan_klarifikasi', () => {
    expect(
      llmTriageOutputSchema.safeParse({
        ...validWithClarification,
        butuh_klarifikasi: true,
        pertanyaan_klarifikasi: null,
      }).success,
    ).toBe(false)

    expect(
      llmTriageOutputSchema.safeParse({
        ...validComplete,
        butuh_klarifikasi: false,
        pertanyaan_klarifikasi: 'Pertanyaan yang tidak semestinya ada?',
      }).success,
    ).toBe(false)
  })

  it('menolak teks melebihi batas karakter Tabel 3.4 (200 / 160 / 240)', () => {
    expect(
      llmTriageOutputSchema.safeParse({
        ...validWithClarification,
        pertanyaan_klarifikasi: 'a'.repeat(201),
      }).success,
    ).toBe(false)

    expect(
      llmTriageOutputSchema.safeParse({
        ...validComplete,
        ringkasan_masalah: 'b'.repeat(161),
      }).success,
    ).toBe(false)

    expect(
      llmTriageOutputSchema.safeParse({
        ...validComplete,
        alasan_singkat: 'c'.repeat(241),
      }).success,
    ).toBe(false)
  })
})

describe('Kebijakan Triase Deterministik Sisi Server (evaluateServerTriagePolicy)', () => {
  const needsClarificationPayload = {
    kategori: 'printer',
    dampak: 'Sedang',
    urgensi: 'Sedang',
    butuh_klarifikasi: true,
    pertanyaan_klarifikasi:
      'Apakah dokumen yang perlu dicetak memiliki tenggat hari ini?',
    ringkasan_masalah: 'Printer bersama ruang teknik mengalami paper jam.',
    alasan_singkat: 'Memengaruhi perangkat bersama; tenggat belum disebutkan.',
  }

  it('mengizinkan klarifikasi pada putaran 0 dan 1 serta menghitung prioritas ITIL 4', () => {
    const r0 = evaluateServerTriagePolicy(needsClarificationPayload, 0)
    expect(r0.prioritas).toBe('P3')
    expect(r0.shouldAskClarification).toBe(true)
    expect(r0.clarificationCappedByServer).toBe(false)
    expect(r0.pertanyaanKlarifikasi).toContain('tenggat hari ini')

    const r1 = evaluateServerTriagePolicy(needsClarificationPayload, 1)
    expect(r1.shouldAskClarification).toBe(true)
    expect(r1.clarificationCappedByServer).toBe(false)
  })

  it('memaksa penutupan klarifikasi saat mencapai batas MAX_CLARIFICATION_ROUNDS (2)', () => {
    const r2 = evaluateServerTriagePolicy(
      needsClarificationPayload,
      MAX_CLARIFICATION_ROUNDS,
    )
    expect(r2.prioritas).toBe('P3')
    expect(r2.shouldAskClarification).toBe(false)
    expect(r2.clarificationCappedByServer).toBe(true)
    expect(r2.pertanyaanKlarifikasi).toBeNull()
  })

  it('menolak currentClarificationCount negatif atau bukan bilangan bulat', () => {
    expect(() =>
      evaluateServerTriagePolicy(needsClarificationPayload, -1),
    ).toThrow(RangeError)
    expect(() =>
      evaluateServerTriagePolicy(needsClarificationPayload, 1.5),
    ).toThrow(RangeError)
  })
})
