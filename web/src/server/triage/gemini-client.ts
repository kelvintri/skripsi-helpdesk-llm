import { GoogleGenAI, Type, type Schema } from '@google/genai'

import {
  IMPACT_LEVELS,
  TICKET_CATEGORIES,
  URGENCY_LEVELS,
} from '#/domain/triage'
import type { TriageErrorCode } from './types'

const DEFAULT_BASE_RETRY_DELAY_MS = 300
const DEFAULT_TEMPERATURE = 0.1

/**
 * Skema JSON terstruktur 7 bidang keluaran Gemini API (Proposal Bab III, Tabel 3.4).
 * Batas panjang teks ditegakkan di deskripsi dan divalidasi ulang via Zod di sisi server
 * agar kompatibel penuh dengan subset OpenAPI Gemini API.
 */
export const TRIAGE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    kategori: {
      type: Type.STRING,
      enum: [...TICKET_CATEGORIES],
      description:
        'Kelas gangguan utama saling lepas: software, hardware, jaringan, akun, atau printer.',
    },
    dampak: {
      type: Type.STRING,
      enum: [...IMPACT_LEVELS],
      description: 'Tingkat dampak operasional PT XYZ: Rendah, Sedang, atau Tinggi.',
    },
    urgensi: {
      type: Type.STRING,
      enum: [...URGENCY_LEVELS],
      description: 'Tingkat urgensi penanganan PT XYZ: Rendah, Sedang, atau Tinggi.',
    },
    butuh_klarifikasi: {
      type: Type.BOOLEAN,
      description:
        'Bernilai true jika informasi dampak atau urgensi belum lengkap dan batas klarifikasi belum tercapai.',
    },
    pertanyaan_klarifikasi: {
      type: Type.STRING,
      nullable: true,
      description:
        'Satu pertanyaan klarifikasi singkat (maksimal 200 karakter) saat butuh_klarifikasi=true, atau null saat butuh_klarifikasi=false.',
    },
    ringkasan_masalah: {
      type: Type.STRING,
      description:
        'Ringkasan inti gangguan berbahasa Indonesia baku (maksimal 160 karakter).',
    },
    alasan_singkat: {
      type: Type.STRING,
      description:
        'Alasan ringkas penentuan kategori, dampak, dan urgensi untuk petugas IT (maksimal 240 karakter).',
    },
  },
  required: [
    'kategori',
    'dampak',
    'urgensi',
    'butuh_klarifikasi',
    'pertanyaan_klarifikasi',
    'ringkasan_masalah',
    'alasan_singkat',
  ],
  propertyOrdering: [
    'kategori',
    'dampak',
    'urgensi',
    'butuh_klarifikasi',
    'pertanyaan_klarifikasi',
    'ringkasan_masalah',
    'alasan_singkat',
  ],
}

export class GeminiClientError extends Error {
  readonly code: TriageErrorCode

  constructor(
    code: TriageErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options)
    this.name = 'GeminiClientError'
    this.code = code
  }
}

export interface GeminiGenerateRequest {
  model: string
  systemInstruction: string
  userPrompt: string
  responseSchema: Schema
  abortSignal: AbortSignal
}

export type GeminiContentCaller = (
  request: GeminiGenerateRequest,
) => Promise<string | undefined>

export interface GeminiClientOptions {
  apiKey?: string
  model: string
  timeoutMs: number
  maxRetries: number
  /** Injeksi pemanggil kustom untuk pengujian unit deterministik tanpa jaringan. */
  caller?: GeminiContentCaller
  /** Injeksi fungsi tidur agar pengujian backoff berjalan instan. */
  sleep?: (ms: number) => Promise<void>
  baseRetryDelayMs?: number
}

export interface GeminiRawResponse {
  rawText: string
  parsedJson: unknown
  modelName: string
  attempts: number
}

export interface GeminiValidatedResponse<T> extends GeminiRawResponse {
  validated: T
}

export interface GeminiTriageClient {
  generateTriageJson(params: {
    systemInstruction: string
    userPrompt: string
  }): Promise<GeminiRawResponse>
  generateTriageJson<T>(params: {
    systemInstruction: string
    userPrompt: string
    validate: (parsedJson: unknown) => T
  }): Promise<GeminiValidatedResponse<T>>
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Membangun pemanggil konten resmi menggunakan SDK @google/genai dengan structured outputs JSON.
 */
export function createSdkContentCaller(apiKey: string): GeminiContentCaller {
  const ai = new GoogleGenAI({ apiKey })

  return async (request) => {
    const response = await ai.models.generateContent({
      model: request.model,
      contents: request.userPrompt,
      config: {
        systemInstruction: request.systemInstruction,
        temperature: DEFAULT_TEMPERATURE,
        responseMimeType: 'application/json',
        responseSchema: request.responseSchema,
        abortSignal: request.abortSignal,
      },
    })

    return response.text
  }
}

async function invokeAttemptWithTimeout(
  caller: GeminiContentCaller,
  request: Omit<GeminiGenerateRequest, 'abortSignal'>,
  timeoutMs: number,
): Promise<string | undefined> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let timedOut = false

  // Gunakan kombinasi AbortController dan Promise.race agar timeout tetap bekerja
  // baik pada fetch SDK maupun mock pengujian yang tidak memantau AbortSignal.
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
      reject(
        new GeminiClientError(
          'TIMEOUT',
          `Permintaan Gemini API melebihi batas waktu ${timeoutMs} ms`,
        ),
      )
    }, timeoutMs)
  })

  const callPromise = Promise.resolve().then(() =>
    caller({ ...request, abortSignal: controller.signal }),
  )
  // Serap rejection susulan agar tidak memicu unhandledRejection setelah timeout menang.
  callPromise.catch(() => undefined)

  try {
    return await Promise.race([callPromise, timeoutPromise])
  } catch (error) {
    if (timedOut) {
      throw error instanceof GeminiClientError
        ? error
        : new GeminiClientError(
            'TIMEOUT',
            `Permintaan Gemini API melebihi batas waktu ${timeoutMs} ms`,
            { cause: error },
          )
    }
    if (error instanceof GeminiClientError) {
      throw error
    }
    throw new GeminiClientError(
      'API_ERROR',
      error instanceof Error && error.message
        ? error.message
        : 'Terjadi galat tidak dikenal saat memanggil Gemini API',
      { cause: error },
    )
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer)
    }
  }
}

function parseJsonResponse(rawText: string | undefined): {
  rawText: string
  parsedJson: unknown
} {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new GeminiClientError(
      'INVALID_JSON',
      'Respons Gemini API kosong dan tidak memuat objek JSON',
    )
  }

  const trimmed = rawText.trim()
  try {
    const parsedJson: unknown = JSON.parse(trimmed)
    return { rawText: trimmed, parsedJson }
  } catch (error) {
    throw new GeminiClientError(
      'INVALID_JSON',
      'Respons Gemini API gagal diurai sebagai JSON valid',
      { cause: error },
    )
  }
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof RangeError) {
    return false
  }
  if (error instanceof GeminiClientError) {
    return error.code !== 'MISSING_API_KEY'
  }
  return true
}

export function createGeminiTriageClient(
  options: GeminiClientOptions,
): GeminiTriageClient {
  const normalizedApiKey = options.apiKey?.trim() ?? ''
  const model = options.model.trim()
  const timeoutMs = Math.max(1, Math.floor(options.timeoutMs))
  const maxRetries = Math.max(0, Math.floor(options.maxRetries))
  const sleep = options.sleep ?? defaultSleep
  const baseRetryDelayMs = Math.max(
    0,
    options.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS,
  )

  const resolvedCaller: GeminiContentCaller | null =
    options.caller ??
    (normalizedApiKey.length > 0
      ? createSdkContentCaller(normalizedApiKey)
      : null)

  async function generateTriageJson(params: {
    systemInstruction: string
    userPrompt: string
  }): Promise<GeminiRawResponse>
  async function generateTriageJson<T>(params: {
    systemInstruction: string
    userPrompt: string
    validate: (parsedJson: unknown) => T
  }): Promise<GeminiValidatedResponse<T>>
  async function generateTriageJson<T>(params: {
    systemInstruction: string
    userPrompt: string
    validate?: (parsedJson: unknown) => T
  }): Promise<GeminiRawResponse | GeminiValidatedResponse<T>> {
    if (!resolvedCaller) {
      throw new GeminiClientError(
        'MISSING_API_KEY',
        'GEMINI_API_KEY belum diatur pada konfigurasi server',
      )
    }

    const totalAttempts = maxRetries + 1
    let lastError: unknown

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      try {
        const rawText = await invokeAttemptWithTimeout(
          resolvedCaller,
          {
            model,
            systemInstruction: params.systemInstruction,
            userPrompt: params.userPrompt,
            responseSchema: TRIAGE_RESPONSE_SCHEMA,
          },
          timeoutMs,
        )

        const parsed = parseJsonResponse(rawText)

        if (params.validate) {
          const validated = params.validate(parsed.parsedJson)
          return {
            rawText: parsed.rawText,
            parsedJson: parsed.parsedJson,
            validated,
            modelName: model,
            attempts: attempt,
          }
        }

        return {
          rawText: parsed.rawText,
          parsedJson: parsed.parsedJson,
          modelName: model,
          attempts: attempt,
        }
      } catch (error) {
        lastError = error
        const shouldRetry = attempt < totalAttempts && isRetryableError(error)
        if (!shouldRetry) {
          throw error
        }

        // Backoff eksponensial ringan antar percobaan gagal untuk meredam gangguan transien API.
        const delayMs = baseRetryDelayMs * 2 ** (attempt - 1)
        await sleep(delayMs)
      }
    }

    throw lastError instanceof GeminiClientError
      ? lastError
      : new GeminiClientError(
          'API_ERROR',
          'Seluruh percobaan pemanggilan Gemini API gagal',
          { cause: lastError },
        )
  }

  return {
    generateTriageJson,
  }
}
