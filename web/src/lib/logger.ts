type LogLevel = 'info' | 'warn' | 'error'

type LogContext = Record<string, unknown>

function serializeError(value: unknown): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(value.cause !== undefined ? { cause: serializeError(value.cause) } : {}),
    }
  }
  return value
}

function sanitizeContext(context: LogContext): LogContext {
  const out: LogContext = {}
  for (const [key, value] of Object.entries(context)) {
    out[key] = serializeError(value)
  }
  return out
}

function emit(level: LogLevel, context: LogContext, message: string): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...sanitizeContext(context),
  })
  if (level === 'error') {
    process.stderr.write(`${payload}\n`)
    return
  }
  process.stdout.write(`${payload}\n`)
}

/**
 * Logger terstruktur low-cardinality (pesan statis + objek konteks terpisah).
 */
export const logger = {
  info(context: LogContext, message: string): void {
    emit('info', context, message)
  },
  warn(context: LogContext, message: string): void {
    emit('warn', context, message)
  },
  error(context: LogContext, message: string): void {
    emit('error', context, message)
  },
}
