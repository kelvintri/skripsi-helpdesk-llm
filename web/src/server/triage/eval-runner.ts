import fs from 'node:fs'
import path from 'node:path'

import {
  evaluateTriagePredictions,
  renderEvaluationMarkdown,
  type EvaluationSummary,
  type TriageEvalRecord,
} from '#/domain/eval-metrics'
import {
  computeItilPriority,
  impactLevelSchema,
  priorityLevelSchema,
  ticketCategorySchema,
  urgencyLevelSchema,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '#/domain/triage'
import type { GeminiContentCaller } from './gemini-client'
import { createTriageRunner } from './triage-service'
import type { TriageRunner } from './types'

export type EvalMode = 'dev' | 'test'

export interface EvalInputRow {
  idTiket: string
  pesanLaporan: string
  gtKategori?: TicketCategory
  gtDampak?: ImpactLevel
  gtUrgensi?: UrgencyLevel
  gtPrioritas?: PriorityLevel
}

export interface RunOfflineEvalOptions {
  mode: EvalMode
  inputPath: string
  outDir: string
  repoRoot?: string
  resume?: boolean
  dryRun?: boolean
  limit?: number
  concurrency?: number
  delayMs?: number
  timeoutMs?: number
  model?: string
  apiKey?: string
  runner?: TriageRunner
  onProgress?: (completed: number, total: number, record: TriageEvalRecord) => void
}

export interface RunOfflineEvalResult {
  summary: EvaluationSummary
  records: TriageEvalRecord[]
  reusedFromCheckpoint: number
  executedNow: number
  paths: {
    checkpointJsonl: string
    predictionsCsv: string
    mismatchesCsv: string
    reportJson: string
    reportMd: string
  }
}

export function parseCsvRecords(rawContent: string): Array<Record<string, string>> {
  const text = rawContent.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        currentCell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentCell)
      currentCell = ''
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
    } else if (ch === '\n') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
    } else {
      currentCell += ch
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell)
    rows.push(currentRow)
  }

  const nonEmptyRows = rows.filter((r) => r.some((cell) => cell.trim().length > 0))
  if (nonEmptyRows.length < 2) return []

  const headers = nonEmptyRows[0].map((h) => h.trim())
  const records: Array<Record<string, string>> = []
  for (let r = 1; r < nonEmptyRows.length; r += 1) {
    const row = nonEmptyRows[r]
    const obj: Record<string, string> = {}
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = (row[c] ?? '').trim()
    }
    records.push(obj)
  }
  return records
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>,
): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

function writeFileAtomically(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`
  fs.writeFileSync(tmpPath, content, 'utf8')
  fs.renameSync(tmpPath, filePath)
}

export function isPathInsideDir(targetPath: string, parentDir: string): boolean {
  const resolvedTarget = path.resolve(targetPath)
  const resolvedParent = path.resolve(parentDir)
  const relative = path.relative(resolvedParent, resolvedTarget)
  if (relative === '') return true
  return !relative.startsWith('..') && !path.isAbsolute(relative)
}

export function assertEvalSafety(params: {
  mode: EvalMode
  inputPath: string
  outDir: string
  rows: readonly EvalInputRow[]
  repoRoot?: string
}): void {
  const { mode, inputPath, outDir, rows, repoRoot } = params

  if (repoRoot && isPathInsideDir(outDir, repoRoot)) {
    throw new Error(
      `Folder keluaran evaluasi (${path.resolve(outDir)}) tidak boleh berada di dalam repositori git (${path.resolve(repoRoot)}). Simpan di luar repo, misalnya D:\\Project\\skripsi\\wa-data\\eval-${mode}.`,
    )
  }

  if (mode === 'dev') {
    const baseName = path.basename(inputPath).toLowerCase()
    if (
      baseName.includes('test_200') ||
      baseName.includes('test-200') ||
      baseName.includes('ground_truth')
    ) {
      throw new Error(
        `Pelanggaran isolasi data: mode --dev menolak berkas uji (${path.basename(inputPath)}). Gunakan dev_prompt.csv untuk kalibrasi prompt.`,
      )
    }
    const leaked = rows.find((r) => /^WA-\d+/i.test(r.idTiket))
    if (leaked) {
      throw new Error(
        `Pelanggaran isolasi data: mode --dev menemukan ID data uji (${leaked.idTiket}). Hentikan agar tidak terjadi data leakage.`,
      )
    }
  }

  if (mode === 'test') {
    for (const row of rows) {
      if (!row.gtKategori || !row.gtDampak || !row.gtUrgensi || !row.gtPrioritas) {
        throw new Error(
          `Mode --test memerlukan kolom ground truth lengkap (kategori_gt, dampak_gt, urgensi_gt, prioritas_gt) pada baris ${row.idTiket}. Jalankan wa_eval_agreement.py --finalize terlebih dahulu.`,
        )
      }
    }
  }
}

export function loadEvalInputCsv(inputPath: string): EvalInputRow[] {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Berkas masukan tidak ditemukan: ${inputPath}`)
  }
  const raw = fs.readFileSync(inputPath, 'utf8')
  const parsed = parseCsvRecords(raw)
  if (parsed.length === 0) {
    throw new Error(`Berkas CSV kosong atau tidak memiliki baris data: ${inputPath}`)
  }

  const rows: EvalInputRow[] = []
  const seenIds = new Set<string>()
  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i]
    const idTiket = item.id_tiket || ''
    const pesanLaporan = item.pesan_laporan || ''
    if (!idTiket || !pesanLaporan) {
      throw new Error(
        `Baris CSV ke-${i + 2} tidak memiliki id_tiket atau pesan_laporan yang valid.`,
      )
    }
    if (seenIds.has(idTiket)) {
      throw new Error(`Ditemukan id_tiket duplikat pada masukan: ${idTiket}`)
    }
    seenIds.add(idTiket)

    const row: EvalInputRow = { idTiket, pesanLaporan }

    const rawKat = item.kategori_gt || ''
    const rawDmp = item.dampak_gt || ''
    const rawUrg = item.urgensi_gt || ''
    const rawPrio = item.prioritas_gt || ''
    if (rawKat || rawDmp || rawUrg || rawPrio) {
      const kat = ticketCategorySchema.parse(rawKat)
      const dmp = impactLevelSchema.parse(rawDmp)
      const urg = urgencyLevelSchema.parse(rawUrg)
      const computedPrio = computeItilPriority(dmp, urg)
      const prio = rawPrio ? priorityLevelSchema.parse(rawPrio) : computedPrio
      if (prio !== computedPrio) {
        throw new Error(
          `Inkonsistensi prioritas_gt pada ${idTiket}: tertulis ${prio}, seharusnya ${computedPrio} untuk (${dmp}, ${urg}).`,
        )
      }
      row.gtKategori = kat
      row.gtDampak = dmp
      row.gtUrgensi = urg
      row.gtPrioritas = prio
    }

    rows.push(row)
  }
  return rows
}

export function loadCompletedCheckpointMap(
  checkpointPath: string,
): Map<string, TriageEvalRecord> {
  const map = new Map<string, TriageEvalRecord>()
  if (!fs.existsSync(checkpointPath)) return map

  const nonEmptyLines = fs
    .readFileSync(checkpointPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  for (let idx = 0; idx < nonEmptyLines.length; idx += 1) {
    const line = nonEmptyLines[idx]
    let parsed: TriageEvalRecord
    try {
      parsed = JSON.parse(line) as TriageEvalRecord
    } catch (error) {
      if (idx === nonEmptyLines.length - 1) {
        break
      }
      throw new Error(
        `Checkpoint JSONL korup pada baris ke-${idx + 1} (${checkpointPath}): ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    if (
      parsed &&
      typeof parsed.idTiket === 'string' &&
      parsed.status === 'ok' &&
      parsed.predKategori
    ) {
      map.set(parsed.idTiket, parsed)
    }
  }
  return map
}

export function createDryRunMockCaller(): GeminiContentCaller {
  return async (request) => {
    const lower = request.userPrompt.toLowerCase()
    let kategori: TicketCategory = 'software'
    if (/\b(printer|print|ngeprint|tinta|toner|paper jam|cleaning)\b/.test(lower)) {
      kategori = 'printer'
    } else if (/\b(wifi|wi-fi|wife|jaringan|internet|lan|vpn|server)\b/.test(lower)) {
      kategori = 'jaringan'
    } else if (/\b(email|pasword|password|akun|login|reset)\b/.test(lower)) {
      kategori = 'akun'
    } else if (/\b(charger|ssd|kipas|kamera|webcam|baterai|adapter|monitor|keyboard|mouse)\b/.test(lower)) {
      kategori = 'hardware'
    }

    const urgensi: UrgencyLevel = /\b(meeting|rapat|tender|hari ini|sekarang)\b/.test(lower)
      ? 'Tinggi'
      : /\b(rusak|error|stuck|konslet|kendala|saving|bergaris)\b/.test(lower)
        ? 'Sedang'
        : 'Rendah'

    const dampak: ImpactLevel = /\b(seluruh tim|satu divisi|semua staf)\b/.test(lower)
      ? 'Tinggi'
      : /\b(lantai 4|bersama|tim proyek|ruangan)\b/.test(lower)
        ? 'Sedang'
        : 'Rendah'

    const butuhKlarifikasi = urgensi !== 'Tinggi' && dampak !== 'Tinggi'
    return JSON.stringify({
      kategori,
      dampak,
      urgensi,
      butuh_klarifikasi: butuhKlarifikasi,
      pertanyaan_klarifikasi: butuhKlarifikasi
        ? 'Apakah kendala ini berdampak ke rekan lain dan ada tenggat hari ini?'
        : null,
      ringkasan_masalah: `Dry-run ringkasan laporan kategori ${kategori}.`,
      alasan_singkat: `Dry-run klasifikasi deterministik (${kategori}, ${dampak}, ${urgensi}).`,
    })
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function runOfflineEval(
  options: RunOfflineEvalOptions,
): Promise<RunOfflineEvalResult> {
  const allRows = loadEvalInputCsv(options.inputPath)
  const targetRows =
    options.limit && options.limit > 0
      ? allRows.slice(0, options.limit)
      : allRows

  assertEvalSafety({
    mode: options.mode,
    inputPath: options.inputPath,
    outDir: options.outDir,
    rows: targetRows,
    repoRoot: options.repoRoot,
  })

  fs.mkdirSync(options.outDir, { recursive: true })
  const prefix = `eval-${options.mode}`
  const paths = {
    checkpointJsonl: path.join(options.outDir, `${prefix}-checkpoint.jsonl`),
    predictionsCsv: path.join(options.outDir, `${prefix}-predictions.csv`),
    mismatchesCsv: path.join(options.outDir, `${prefix}-mismatches.csv`),
    reportJson: path.join(options.outDir, `${prefix}-report.json`),
    reportMd: path.join(options.outDir, `${prefix}-report.md`),
  }

  const checkpointMap = options.resume
    ? loadCompletedCheckpointMap(paths.checkpointJsonl)
    : new Map<string, TriageEvalRecord>()

  if (!options.resume && fs.existsSync(paths.checkpointJsonl)) {
    fs.unlinkSync(paths.checkpointJsonl)
  }

  const modelName = options.dryRun
    ? 'dry-run-mock'
    : (options.model?.trim() || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite')

  const runner: TriageRunner =
    options.runner ??
    createTriageRunner(
      options.dryRun
        ? {
            model: modelName,
            caller: createDryRunMockCaller(),
            maxRetries: 0,
            timeoutMs: 5000,
          }
        : {
            model: modelName,
            apiKey: options.apiKey,
            timeoutMs: options.timeoutMs,
          },
    )

  const concurrency = Math.max(1, Math.floor(options.concurrency ?? 2))
  const delayMs = options.dryRun ? 0 : Math.max(0, Math.floor(options.delayMs ?? 300))

  const resultById = new Map<string, TriageEvalRecord>()
  const pendingRows: EvalInputRow[] = []

  for (const row of targetRows) {
    const cached = checkpointMap.get(row.idTiket)
    if (cached) {
      resultById.set(row.idTiket, {
        ...cached,
        pesanLaporan: row.pesanLaporan,
        gtKategori: row.gtKategori ?? null,
        gtDampak: row.gtDampak ?? null,
        gtUrgensi: row.gtUrgensi ?? null,
        gtPrioritas: row.gtPrioritas ?? null,
      })
    } else {
      pendingRows.push(row)
    }
  }

  const reusedFromCheckpoint = resultById.size
  let completedCount = reusedFromCheckpoint
  let nextIdx = 0

  async function worker(): Promise<void> {
    while (true) {
      const idx = nextIdx
      nextIdx += 1
      if (idx >= pendingRows.length) return

      const row = pendingRows[idx]
      const triageRes = await runner({
        conversationMessages: [
          {
            role: 'user',
            text: row.pesanLaporan,
            timestamp: new Date().toISOString(),
          },
        ],
        clarificationCount: 0,
      })

      const record: TriageEvalRecord =
        triageRes.kind === 'ok'
          ? {
              idTiket: row.idTiket,
              pesanLaporan: row.pesanLaporan,
              status: 'ok',
              modelName: triageRes.modelName,
              latencyMs: triageRes.latencyMs,
              predKategori: triageRes.decision.kategori,
              predDampak: triageRes.decision.dampak,
              predUrgensi: triageRes.decision.urgensi,
              predPrioritas: triageRes.decision.prioritas,
              predButuhKlarifikasi: triageRes.decision.shouldAskClarification,
              predPertanyaanKlarifikasi: triageRes.decision.pertanyaanKlarifikasi,
              predRingkasan: triageRes.decision.ringkasanMasalah,
              predAlasan: triageRes.decision.alasanSingkat,
              gtKategori: row.gtKategori ?? null,
              gtDampak: row.gtDampak ?? null,
              gtUrgensi: row.gtUrgensi ?? null,
              gtPrioritas: row.gtPrioritas ?? null,
            }
          : {
              idTiket: row.idTiket,
              pesanLaporan: row.pesanLaporan,
              status: 'fallback',
              modelName: triageRes.modelName,
              latencyMs: triageRes.latencyMs,
              errorCode: triageRes.errorCode,
              errorMessage: triageRes.errorMessage,
              gtKategori: row.gtKategori ?? null,
              gtDampak: row.gtDampak ?? null,
              gtUrgensi: row.gtUrgensi ?? null,
              gtPrioritas: row.gtPrioritas ?? null,
            }

      resultById.set(row.idTiket, record)
      fs.appendFileSync(paths.checkpointJsonl, `${JSON.stringify(record)}\n`, 'utf8')
      completedCount += 1
      options.onProgress?.(completedCount, targetRows.length, record)

      if (delayMs > 0 && nextIdx < pendingRows.length) {
        await defaultSleep(delayMs)
      }
    }
  }

  const workerCount = Math.min(concurrency, Math.max(1, pendingRows.length))
  if (pendingRows.length > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => worker()))
  }

  const orderedRecords = targetRows.map((row) => resultById.get(row.idTiket)!)
  const summary = evaluateTriagePredictions({
    mode: options.mode,
    modelName,
    records: orderedRecords,
  })

  const predHeaders = [
    'id_tiket',
    'status',
    'model_name',
    'latency_ms',
    'pred_kategori',
    'pred_dampak',
    'pred_urgensi',
    'pred_prioritas',
    'pred_butuh_klarifikasi',
    'pred_pertanyaan_klarifikasi',
    'pred_ringkasan_masalah',
    'pred_alasan_singkat',
    'gt_kategori',
    'gt_dampak',
    'gt_urgensi',
    'gt_prioritas',
    'cocok_kategori',
    'cocok_dampak',
    'cocok_urgensi',
    'cocok_prioritas',
    'error_code',
    'error_message',
    'pesan_laporan',
  ] as const

  const toRow = (r: TriageEvalRecord) => [
    r.idTiket,
    r.status,
    r.modelName,
    r.latencyMs,
    r.predKategori ?? '',
    r.predDampak ?? '',
    r.predUrgensi ?? '',
    r.predPrioritas ?? '',
    r.predButuhKlarifikasi === null || r.predButuhKlarifikasi === undefined
      ? ''
      : r.predButuhKlarifikasi
        ? 'YA'
        : 'TIDAK',
    r.predPertanyaanKlarifikasi ?? '',
    r.predRingkasan ?? '',
    r.predAlasan ?? '',
    r.gtKategori ?? '',
    r.gtDampak ?? '',
    r.gtUrgensi ?? '',
    r.gtPrioritas ?? '',
    r.gtKategori && r.predKategori ? (r.gtKategori === r.predKategori ? '1' : '0') : '',
    r.gtDampak && r.predDampak ? (r.gtDampak === r.predDampak ? '1' : '0') : '',
    r.gtUrgensi && r.predUrgensi ? (r.gtUrgensi === r.predUrgensi ? '1' : '0') : '',
    r.gtPrioritas && r.predPrioritas ? (r.gtPrioritas === r.predPrioritas ? '1' : '0') : '',
    r.errorCode ?? '',
    r.errorMessage ?? '',
    r.pesanLaporan,
  ]

  const mismatchRecords = orderedRecords.filter(
    (r) =>
      r.status === 'fallback' ||
      (r.gtKategori && r.predKategori !== r.gtKategori) ||
      (r.gtDampak && r.predDampak !== r.gtDampak) ||
      (r.gtUrgensi && r.predUrgensi !== r.gtUrgensi) ||
      (r.gtPrioritas && r.predPrioritas !== r.gtPrioritas),
  )

  writeFileAtomically(
    paths.predictionsCsv,
    serializeCsv(predHeaders, orderedRecords.map(toRow)),
  )
  writeFileAtomically(
    paths.mismatchesCsv,
    serializeCsv(predHeaders, mismatchRecords.map(toRow)),
  )
  writeFileAtomically(paths.reportJson, `${JSON.stringify(summary, null, 2)}\n`)
  writeFileAtomically(paths.reportMd, `${renderEvaluationMarkdown(summary)}\n`)

  return {
    summary,
    records: orderedRecords,
    reusedFromCheckpoint,
    executedNow: pendingRows.length,
    paths,
  }
}
