import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  IMPACT_LEVELS,
  MAX_CLARIFICATION_ROUNDS,
  TICKET_CATEGORIES,
  URGENCY_LEVELS,
  llmTriageOutputSchema,
} from '#/domain/triage'
import { logger } from '#/lib/logger'
import {
  TRIAGE_RESPONSE_SCHEMA,
  type GeminiContentCaller,
  type GeminiGenerateRequest,
} from './gemini-client'
import { buildTriageSystemInstruction, buildTriageUserPrompt } from './prompt'
import { createTriageRunner } from './triage-service'
import type { TriageRunInput } from './types'

function makeInput(overrides: Partial<TriageRunInput> = {}): TriageRunInput {
  return {
    conversationMessages: [
      {
        role: 'user',
        text: 'Min, Wi-Fi sama LAN di site proyek barat mati total, satu tim tidak bisa akses server padahal kirim laporan hari ini jam 11 dan tidak ada koneksi cadangan.',
        timestamp: '2026-12-17T08:00:00.000Z',
      },
    ],
    clarificationCount: 0,
    reporterLocation: 'Site Proyek Barat',
    ...overrides,
  }
}

const instantSleep = vi.fn(async (_ms: number) => undefined)

describe('Prompt Modular & Skema Terstruktur Gemini (Bab III Subbab 3.5.3)', () => {
  it('menyusun 4 bagian system instruction lengkap dengan rubrik dan contoh few-shot valid', () => {
    const instruction = buildTriageSystemInstruction()

    expect(instruction).toContain('## 1. Peran Sistem dan Batasan Perilaku')
    expect(instruction).toContain('## 2. Definisi Rubrik Operasional PT XYZ')
    expect(instruction).toContain('## 3. Aturan Pemicuan Klarifikasi')
    expect(instruction).toContain('## 4. Contoh Few-Shot')
    expect(instruction).toContain('knowledge base')
    expect(instruction).toContain('tindakan otomatis')
    expect(instruction).toContain(String(MAX_CLARIFICATION_ROUNDS))

    for (const category of TICKET_CATEGORIES) {
      expect(instruction).toContain(category)
    }
    for (const level of IMPACT_LEVELS) {
      expect(instruction).toContain(level)
    }

    const jsonLines = instruction
      .split('\n')
      .filter((line) => line.startsWith('{"kategori":'))
    expect(jsonLines).toHaveLength(6)
    expect(instruction.length).toBeLessThan(9000)
    expect(instruction).toContain('"tiang"')
    expect(instruction).toContain('"nggih"')

    const seenKategori = new Set<string>()
    const seenDampak = new Set<string>()
    const seenUrgensi = new Set<string>()

    for (const line of jsonLines) {
      const parsed = llmTriageOutputSchema.parse(JSON.parse(line))
      seenKategori.add(parsed.kategori)
      seenDampak.add(parsed.dampak)
      seenUrgensi.add(parsed.urgensi)
    }

    for (const category of TICKET_CATEGORIES) {
      expect(seenKategori.has(category)).toBe(true)
    }
    for (const level of IMPACT_LEVELS) {
      expect(seenDampak.has(level)).toBe(true)
    }
    for (const level of URGENCY_LEVELS) {
      expect(seenUrgensi.has(level)).toBe(true)
    }
  })

  it('menyertakan konteks lokasi, transkrip, dan status batas klarifikasi pada user prompt', () => {
    const promptRound0 = buildTriageUserPrompt(
      makeInput({ clarificationCount: 0, reporterLocation: 'Head Office Lt. 2' }),
    )
    expect(promptRound0).toContain('Head Office Lt. 2')
    expect(promptRound0).toContain('0 dari maksimal 2')
    expect(promptRound0).toContain('Masih tersisa 2 putaran klarifikasi')
    expect(promptRound0).toContain('1. [Pelapor]:')

    const promptAtCap = buildTriageUserPrompt(
      makeInput({
        clarificationCount: MAX_CLARIFICATION_ROUNDS,
        conversationMessages: [
          {
            role: 'user',
            text: 'AutoCAD error min',
            timestamp: '2026-12-17T08:00:00.000Z',
          },
          {
            role: 'assistant',
            text: 'Apakah ada tenggat hari ini?',
            timestamp: '2026-12-17T08:01:00.000Z',
          },
          {
            role: 'user',
            text: 'Tolong dicek aja min',
            timestamp: '2026-12-17T08:02:00.000Z',
          },
        ],
      }),
    )
    expect(promptAtCap).toContain('BATAS MAKSIMAL KLARIFIKASI TERCAPAI')
    expect(promptAtCap).toContain('2. [Bot Helpdesk]: Apakah ada tenggat hari ini?')
  })

  it('mendefinisikan 7 bidang wajib Tabel 3.4 pada TRIAGE_RESPONSE_SCHEMA', () => {
    expect(TRIAGE_RESPONSE_SCHEMA.required).toEqual([
      'kategori',
      'dampak',
      'urgensi',
      'butuh_klarifikasi',
      'pertanyaan_klarifikasi',
      'ringkasan_masalah',
      'alasan_singkat',
    ])
    expect(TRIAGE_RESPONSE_SCHEMA.properties?.kategori?.enum).toEqual([
      ...TICKET_CATEGORIES,
    ])
    expect(TRIAGE_RESPONSE_SCHEMA.properties?.dampak?.enum).toEqual([
      ...IMPACT_LEVELS,
    ])
    expect(TRIAGE_RESPONSE_SCHEMA.properties?.urgensi?.enum).toEqual([
      ...URGENCY_LEVELS,
    ])
    expect(
      TRIAGE_RESPONSE_SCHEMA.properties?.pertanyaan_klarifikasi?.nullable,
    ).toBe(true)
  })
})

describe('Triage Service (createTriageRunner)', () => {
  beforeEach(() => {
    instantSleep.mockClear()
    vi.spyOn(logger, 'info').mockImplementation(() => undefined)
    vi.spyOn(logger, 'warn').mockImplementation(() => undefined)
    vi.spyOn(logger, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('memproses laporan informal lengkap menjadi kind ok dengan prioritas ITIL 4 deterministik', async () => {
    const rawPayload = {
      kategori: 'jaringan',
      dampak: 'Tinggi',
      urgensi: 'Tinggi',
      butuh_klarifikasi: false,
      pertanyaan_klarifikasi: null,
      ringkasan_masalah: 'Koneksi Wi-Fi dan LAN site proyek barat terputus total.',
      alasan_singkat:
        'Seluruh tim site gagal mengakses server menjelang tenggat laporan harian hari ini.',
    }

    const receivedRequests: GeminiGenerateRequest[] = []
    const caller: GeminiContentCaller = async (request) => {
      receivedRequests.push(request)
      return JSON.stringify(rawPayload)
    }

    let currentMs = 1000
    const runner = createTriageRunner({
      model: 'gemini-2.5-flash',
      timeoutMs: 500,
      maxRetries: 2,
      caller,
      sleep: instantSleep,
      now: () => {
        const value = currentMs
        currentMs += 125
        return value
      },
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('ok')
    if (result.kind !== 'ok') return

    expect(result.modelName).toBe('gemini-2.5-flash')
    expect(result.latencyMs).toBe(125)
    expect(result.rawResponseJson).toEqual(rawPayload)
    expect(result.decision).toEqual({
      kategori: 'jaringan',
      dampak: 'Tinggi',
      urgensi: 'Tinggi',
      prioritas: 'P1',
      ringkasanMasalah: rawPayload.ringkasan_masalah,
      alasanSingkat: rawPayload.alasan_singkat,
      shouldAskClarification: false,
      clarificationCappedByServer: false,
      pertanyaanKlarifikasi: null,
    })
    expect(receivedRequests).toHaveLength(1)
    expect(receivedRequests[0]?.responseSchema).toBe(TRIAGE_RESPONSE_SCHEMA)
  })

  it('mengembalikan 1 pertanyaan klarifikasi untuk laporan ambigu pada putaran 0', async () => {
    const rawPayload = {
      kategori: 'software',
      dampak: 'Rendah',
      urgensi: 'Sedang',
      butuh_klarifikasi: true,
      pertanyaan_klarifikasi:
        'Apakah kendala AutoCAD ini hanya dialami Anda sendiri dan apakah ada tenggat pekerjaan hari ini?',
      ringkasan_masalah: 'Aplikasi AutoCAD pada laptop pelapor gagal dibuka.',
      alasan_singkat:
        'Gangguan aplikasi kerja pada satu perangkat; cakupan pengguna dan tenggat belum jelas.',
    }

    const runner = createTriageRunner({
      caller: async () => JSON.stringify(rawPayload),
      sleep: instantSleep,
    })

    const result = await runner(
      makeInput({
        clarificationCount: 0,
        conversationMessages: [
          {
            role: 'user',
            text: 'Min, AutoCAD di laptop saya gak bisa dibuka.',
            timestamp: '2026-12-17T08:10:00.000Z',
          },
        ],
      }),
    )

    expect(result.kind).toBe('ok')
    if (result.kind !== 'ok') return

    expect(result.decision.prioritas).toBe('P4')
    expect(result.decision.shouldAskClarification).toBe(true)
    expect(result.decision.clarificationCappedByServer).toBe(false)
    expect(result.decision.pertanyaanKlarifikasi).toBe(
      rawPayload.pertanyaan_klarifikasi,
    )
    expect(result.decision.pertanyaanKlarifikasi?.length ?? 0).toBeLessThanOrEqual(
      200,
    )
  })

  it('memaksa penutupan klarifikasi di sisi server ketika clarificationCount mencapai 2', async () => {
    // Simulasi model tetap meminta klarifikasi meskipun batas 2 putaran sudah tercapai.
    const rawPayload = {
      kategori: 'printer',
      dampak: 'Sedang',
      urgensi: 'Tinggi',
      butuh_klarifikasi: true,
      pertanyaan_klarifikasi: 'Apakah masih ada printer cadangan di ruangan lain?',
      ringkasan_masalah:
        'Printer A3 ruang administrasi mengalami paper jam saat cetak dokumen.',
      alasan_singkat:
        'Memengaruhi perangkat bersama untuk tenggat tender hari ini.',
    }

    const runner = createTriageRunner({
      caller: async () => JSON.stringify(rawPayload),
      sleep: instantSleep,
    })

    const result = await runner(
      makeInput({ clarificationCount: MAX_CLARIFICATION_ROUNDS }),
    )

    expect(result.kind).toBe('ok')
    if (result.kind !== 'ok') return

    expect(result.decision.prioritas).toBe('P2')
    expect(result.decision.shouldAskClarification).toBe(false)
    expect(result.decision.clarificationCappedByServer).toBe(true)
    expect(result.decision.pertanyaanKlarifikasi).toBeNull()
  })

  it('berhasil pulih saat galat API transien lalu sukses pada percobaan retry', async () => {
    let callCount = 0
    const caller: GeminiContentCaller = async () => {
      callCount += 1
      if (callCount === 1) {
        throw new Error('503 Service Unavailable')
      }
      return JSON.stringify({
        kategori: 'akun',
        dampak: 'Rendah',
        urgensi: 'Tinggi',
        butuh_klarifikasi: false,
        pertanyaan_klarifikasi: null,
        ringkasan_masalah: 'Akun email kantor terkunci saat pengiriman dokumen lelang.',
        alasan_singkat:
          'Satu akun individu terdampak namun dibutuhkan segera untuk dokumen lelang hari ini.',
      })
    }

    const runner = createTriageRunner({
      maxRetries: 2,
      baseRetryDelayMs: 100,
      caller,
      sleep: instantSleep,
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('ok')
    expect(callCount).toBe(2)
    expect(instantSleep).toHaveBeenCalledTimes(1)
    expect(instantSleep).toHaveBeenCalledWith(100)
    if (result.kind === 'ok') {
      expect(result.decision.prioritas).toBe('P3')
    }
  })

  it('berhasil pulih saat respons JSON tidak valid transien lalu valid pada retry', async () => {
    let callCount = 0
    const caller: GeminiContentCaller = async () => {
      callCount += 1
      if (callCount === 1) {
        return '{json tidak valid'
      }
      return JSON.stringify({
        kategori: 'hardware',
        dampak: 'Rendah',
        urgensi: 'Rendah',
        butuh_klarifikasi: false,
        pertanyaan_klarifikasi: null,
        ringkasan_masalah: 'Tetikus PC admin perlu penggantian rutin.',
        alasan_singkat:
          'Satu pengguna terdampak dan pekerjaan masih berjalan dengan perangkat cadangan.',
      })
    }

    const runner = createTriageRunner({
      maxRetries: 2,
      baseRetryDelayMs: 50,
      caller,
      sleep: instantSleep,
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('ok')
    expect(callCount).toBe(2)
    expect(instantSleep).toHaveBeenCalledWith(50)
    if (result.kind === 'ok') {
      expect(result.decision.prioritas).toBe('P4')
    }
  })

  it('menghabiskan retry dan mengembalikan fallback TIMEOUT saat API menggantung', async () => {
    const abortedSignals: boolean[] = []
    let attempts = 0

    const hangingCaller: GeminiContentCaller = (request) => {
      attempts += 1
      request.abortSignal.addEventListener('abort', () => {
        abortedSignals.push(request.abortSignal.aborted)
      })
      // Sengaja tidak pernah resolve untuk memverifikasi timeout + AbortController.
      return new Promise<string | undefined>(() => undefined)
    }

    const runner = createTriageRunner({
      timeoutMs: 25,
      maxRetries: 2,
      baseRetryDelayMs: 10,
      caller: hangingCaller,
      sleep: instantSleep,
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('fallback')
    expect(attempts).toBe(3)
    expect(abortedSignals).toEqual([true, true, true])
    expect(instantSleep).toHaveBeenCalledTimes(2)
    expect(instantSleep).toHaveBeenNthCalledWith(1, 10)
    expect(instantSleep).toHaveBeenNthCalledWith(2, 20)
    if (result.kind === 'fallback') {
      expect(result.errorCode).toBe('TIMEOUT')
      expect(result.modelName).toBe('gemini-3.5-flash-lite')
    }
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('menghabiskan retry dan mengembalikan fallback API_ERROR saat galat API persisten', async () => {
    let attempts = 0
    const runner = createTriageRunner({
      maxRetries: 2,
      baseRetryDelayMs: 5,
      caller: async () => {
        attempts += 1
        throw new Error('429 Too Many Requests')
      },
      sleep: instantSleep,
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('fallback')
    expect(attempts).toBe(3)
    expect(instantSleep).toHaveBeenCalledTimes(2)
    if (result.kind === 'fallback') {
      expect(result.errorCode).toBe('API_ERROR')
      expect(result.errorMessage).toContain('429 Too Many Requests')
    }
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('menghabiskan retry dan mengembalikan fallback INVALID_JSON saat JSON rusak persisten', async () => {
    let attempts = 0
    const runner = createTriageRunner({
      maxRetries: 2,
      baseRetryDelayMs: 5,
      caller: async () => {
        attempts += 1
        return 'bukan-json-sama-sekali'
      },
      sleep: instantSleep,
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('fallback')
    expect(attempts).toBe(3)
    if (result.kind === 'fallback') {
      expect(result.errorCode).toBe('INVALID_JSON')
    }
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('menghabiskan retry dan mengembalikan fallback SCHEMA_VALIDATION_ERROR saat enum di luar rubrik', async () => {
    let attempts = 0
    const runner = createTriageRunner({
      maxRetries: 2,
      baseRetryDelayMs: 5,
      caller: async () => {
        attempts += 1
        return JSON.stringify({
          kategori: 'keamanan',
          dampak: 'Kritis',
          urgensi: 'Tinggi',
          butuh_klarifikasi: false,
          pertanyaan_klarifikasi: null,
          ringkasan_masalah: 'Percobaan label di luar rubrik operasional.',
          alasan_singkat: 'Enum tidak cocok dengan Tabel 3.2 dan Tabel 3.3.',
        })
      },
      sleep: instantSleep,
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('fallback')
    expect(attempts).toBe(3)
    if (result.kind === 'fallback') {
      expect(result.errorCode).toBe('SCHEMA_VALIDATION_ERROR')
    }
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('mengembalikan fallback MISSING_API_KEY tanpa melempar galat saat GEMINI_API_KEY kosong', async () => {
    const runner = createTriageRunner({
      env: { GEMINI_MODEL: 'gemini-2.5-flash' },
    })

    const result = await runner(makeInput())

    expect(result.kind).toBe('fallback')
    if (result.kind === 'fallback') {
      expect(result.errorCode).toBe('MISSING_API_KEY')
      expect(result.modelName).toBe('gemini-2.5-flash')
      expect(result.latencyMs).toBeGreaterThanOrEqual(0)
    }
    expect(logger.error).toHaveBeenCalledTimes(1)
  })

  it('tidak pernah melempar galat tak tertangani meskipun clarificationCount tidak valid', async () => {
    const runner = createTriageRunner({
      maxRetries: 2,
      caller: async () =>
        JSON.stringify({
          kategori: 'software',
          dampak: 'Rendah',
          urgensi: 'Rendah',
          butuh_klarifikasi: false,
          pertanyaan_klarifikasi: null,
          ringkasan_masalah: 'Permintaan instalasi aplikasi kerja.',
          alasan_singkat: 'Permintaan rutin satu pengguna.',
        }),
      sleep: instantSleep,
    })

    const result = await runner(makeInput({ clarificationCount: -1 }))

    expect(result.kind).toBe('fallback')
    if (result.kind === 'fallback') {
      expect(result.errorCode).toBe('SCHEMA_VALIDATION_ERROR')
    }
    expect(logger.error).toHaveBeenCalledTimes(1)
  })
})
