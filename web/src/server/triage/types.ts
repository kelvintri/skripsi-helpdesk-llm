import type { TriageMessageTurn } from '#/domain/ticket'
import type { ServerTriageDecision } from '#/domain/triage'

export type TriageErrorCode =
  | 'MISSING_API_KEY'
  | 'TIMEOUT'
  | 'API_ERROR'
  | 'INVALID_JSON'
  | 'SCHEMA_VALIDATION_ERROR'

export interface TriageRunInput {
  conversationMessages: readonly TriageMessageTurn[]
  clarificationCount: number
  reporterLocation?: string
}

export type TriageRunResult =
  | {
      kind: 'ok'
      decision: ServerTriageDecision
      modelName: string
      rawResponseJson: unknown
      latencyMs: number
    }
  | {
      kind: 'fallback'
      errorCode: TriageErrorCode
      errorMessage: string
      modelName: string
      latencyMs: number
    }

export type TriageRunner = (input: TriageRunInput) => Promise<TriageRunResult>
