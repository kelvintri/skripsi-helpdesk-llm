import { ZodError } from 'zod'

import {
  evaluateServerTriagePolicy,
  type ServerTriageDecision,
} from '#/domain/triage'
import { getGeminiConfig } from '#/lib/env'
import { logger } from '#/lib/logger'
import {
  GeminiClientError,
  createGeminiTriageClient,
  createSdkContentCaller,
  type GeminiContentCaller,
} from './gemini-client'
import { buildTriageSystemInstruction, buildTriageUserPrompt } from './prompt'
import type {
  TriageErrorCode,
  TriageRunInput,
  TriageRunResult,
  TriageRunner,
} from './types'

const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const DEFAULT_TIMEOUT_MS = 15000
const DEFAULT_MAX_RETRIES = 2

export interface CreateTriageRunnerOptions {
  /** Override variabel lingkungan agar pengujian tidak bergantung pada process.env global. */
  env?: Record<string, string | undefined>
  apiKey?: string
  model?: string
  timeoutMs?: number
  maxRetries?: number
  /** Injeksi pemanggil konten kustom untuk pengujian unit tanpa koneksi jaringan. */
  caller?: GeminiContentCaller
  /** Injeksi fungsi tidur agar pengujian retry berjalan instan. */
  sleep?: (ms: number) => Promise<void>
  baseRetryDelayMs?: number
  /** Injeksi sumber waktu untuk pengukuran latensi deterministik. */
  now?: () => number
}

interface ResolvedRuntimeConfig {
  apiKey: string
  model: string
  timeoutMs: number
  maxRetries: number
}

type ConfigResolution =
  | { ok: true; config: ResolvedRuntimeConfig }
  | {
      ok: false
      modelName: string
      errorCode: TriageErrorCode
      errorMessage: string
    }

function formatZodIssues(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const pathLabel = issue.path.map(String).join('.')
      return pathLabel ? `${pathLabel}: ${issue.message}` : issue.message
    })
    .join('; ')
}

function resolveRuntimeConfig(
  options: CreateTriageRunnerOptions,
): ConfigResolution {
  const env = options.env ?? process.env
  const apiKey = (options.apiKey ?? env.GEMINI_API_KEY ?? '').trim()
  const fallbackModel =
    (options.model ?? env.GEMINI_MODEL ?? '').trim() || DEFAULT_MODEL

  if (!options.caller && apiKey.length === 0) {
    return {
      ok: false,
      modelName: fallbackModel,
      errorCode: 'MISSING_API_KEY',
      errorMessage: 'GEMINI_API_KEY belum diatur pada variabel lingkungan server',
    }
  }

  let envModel = DEFAULT_MODEL
  let envTimeoutMs = DEFAULT_TIMEOUT_MS
  let envMaxRetries = DEFAULT_MAX_RETRIES

  try {
    const parsedEnv = getGeminiConfig({
      ...env,
      // Isi placeholder khusus saat caller diinjeksi agar pembacaan parameter env lain tetap tervalidasi.
      GEMINI_API_KEY: apiKey || 'injected-caller',
    })
    envModel = parsedEnv.model
    envTimeoutMs = parsedEnv.timeoutMs
    envMaxRetries = parsedEnv.maxRetries
  } catch (error) {
    logger.warn(
      { error },
      'Konfigurasi env Gemini tidak valid; menggunakan nilai bawaan aman',
    )
  }

  return {
    ok: true,
    config: {
      apiKey,
      model: options.model?.trim() || envModel,
      timeoutMs: options.timeoutMs ?? envTimeoutMs,
      maxRetries: options.maxRetries ?? envMaxRetries,
    },
  }
}

function classifyUnexpectedError(error: unknown): {
  errorCode: TriageErrorCode
  errorMessage: string
} {
  if (error instanceof GeminiClientError) {
    return {
      errorCode: error.code,
      errorMessage: error.message,
    }
  }
  if (error instanceof ZodError) {
    return {
      errorCode: 'SCHEMA_VALIDATION_ERROR',
      errorMessage: formatZodIssues(error),
    }
  }
  if (error instanceof RangeError) {
    return {
      errorCode: 'SCHEMA_VALIDATION_ERROR',
      errorMessage: error.message,
    }
  }
  return {
    errorCode: 'API_ERROR',
    errorMessage:
      error instanceof Error && error.message
        ? error.message
        : 'Terjadi galat tidak terduga pada mesin triase Gemini',
  }
}

/**
 * Membuat fungsi triase Gemini yang selalu mengembalikan TriageRunResult ('ok' atau 'fallback')
 * tanpa pernah melempar galat tak tertangani ke pemanggil webhook.
 */
export function createTriageRunner(
  options: CreateTriageRunnerOptions = {},
): TriageRunner {
  const now = options.now ?? Date.now
  const systemInstruction = buildTriageSystemInstruction()

  // Cache instance SDK berdasarkan apiKey agar koneksi dan alokasi klien dapat dipakai ulang di produksi.
  let cachedSdkKey: string | undefined
  let cachedSdkCaller: GeminiContentCaller | undefined

  function getOrCreateCaller(apiKey: string): GeminiContentCaller {
    if (options.caller) {
      return options.caller
    }
    if (cachedSdkCaller && cachedSdkKey === apiKey) {
      return cachedSdkCaller
    }
    cachedSdkKey = apiKey
    cachedSdkCaller = createSdkContentCaller(apiKey)
    return cachedSdkCaller
  }

  return async function runTriage(
    input: TriageRunInput,
  ): Promise<TriageRunResult> {
    const startMs = now()
    let activeModelName = DEFAULT_MODEL

    try {
      const resolved = resolveRuntimeConfig(options)
      if (!resolved.ok) {
        const latencyMs = Math.max(0, Math.round(now() - startMs))
        logger.error(
          {
            errorCode: resolved.errorCode,
            modelName: resolved.modelName,
            latencyMs,
            clarificationCount: input.clarificationCount,
          },
          'Triase Gemini gagal karena konfigurasi API tidak lengkap',
        )
        return {
          kind: 'fallback',
          errorCode: resolved.errorCode,
          errorMessage: resolved.errorMessage,
          modelName: resolved.modelName,
          latencyMs,
        }
      }

      const { config } = resolved
      activeModelName = config.model

      const userPrompt = buildTriageUserPrompt(input)
      const client = createGeminiTriageClient({
        apiKey: config.apiKey,
        model: config.model,
        timeoutMs: config.timeoutMs,
        maxRetries: config.maxRetries,
        caller: getOrCreateCaller(config.apiKey),
        sleep: options.sleep,
        baseRetryDelayMs: options.baseRetryDelayMs,
      })

      const response = await client.generateTriageJson<ServerTriageDecision>({
        systemInstruction,
        userPrompt,
        validate: (parsedJson) => {
          try {
            return evaluateServerTriagePolicy(
              parsedJson,
              input.clarificationCount,
            )
          } catch (error) {
            if (error instanceof ZodError) {
              throw new GeminiClientError(
                'SCHEMA_VALIDATION_ERROR',
                formatZodIssues(error),
                { cause: error },
              )
            }
            throw error
          }
        },
      })

      const latencyMs = Math.max(0, Math.round(now() - startMs))
      const decision = response.validated

      logger.info(
        {
          modelName: response.modelName,
          latencyMs,
          attempts: response.attempts,
          kategori: decision.kategori,
          dampak: decision.dampak,
          urgensi: decision.urgensi,
          prioritas: decision.prioritas,
          shouldAskClarification: decision.shouldAskClarification,
          clarificationCappedByServer: decision.clarificationCappedByServer,
        },
        'Triase Gemini selesai',
      )

      return {
        kind: 'ok',
        decision,
        modelName: response.modelName,
        rawResponseJson: response.parsedJson,
        latencyMs,
      }
    } catch (error) {
      const latencyMs = Math.max(0, Math.round(now() - startMs))
      const { errorCode, errorMessage } = classifyUnexpectedError(error)

      logger.error(
        {
          errorCode,
          modelName: activeModelName,
          latencyMs,
          clarificationCount: input.clarificationCount,
          error,
        },
        'Triase Gemini gagal; beralih ke fallback manual',
      )

      return {
        kind: 'fallback',
        errorCode,
        errorMessage,
        modelName: activeModelName,
        latencyMs,
      }
    }
  }
}

/** Runner triase Gemini bawaan yang membaca konfigurasi dari variabel lingkungan server. */
export const runGeminiTriage: TriageRunner = createTriageRunner()
