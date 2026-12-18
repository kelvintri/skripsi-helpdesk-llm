import path from 'node:path'
import { config } from 'dotenv'

config({ path: ['.env.local', '.env'] })

import { formatIdDecimal, formatIdPercent } from '../src/domain/eval-metrics'
import { runOfflineEval, type EvalMode } from '../src/server/triage/eval-runner'

interface CliArgs {
  mode: EvalMode
  inputPath: string
  outDir: string
  resume: boolean
  dryRun: boolean
  limit?: number
  concurrency: number
  delayMs: number
  timeoutMs?: number
  model?: string
}

const DEFAULT_WA_ROOT = 'D:\\Project\\skripsi\\wa-data'

function printUsage(): void {
  console.log(`
Pemakaian:
  pnpm eval:triage -- --mode <dev|test> [opsi]

Opsi:
  --mode <dev|test>    Mode evaluasi: 'dev' (dev_prompt.csv) atau 'test' (ground_truth_200.csv)
  --input <path>       Path berkas CSV masukan (bawaan otomatis sesuai mode di D:\\Project\\skripsi\\wa-data\\final\\)
  --out-dir <path>     Folder keluaran di luar repo git (bawaan: D:\\Project\\skripsi\\wa-data\\eval-<mode>)
  --resume             Lanjutkan dari checkpoint JSONL (lewati baris ok, ulangi baris fallback)
  --dry-run            Jalankan alur penuh dengan pemanggil mock deterministik tanpa panggilan API Gemini
  --limit <N>          Batasi jumlah baris pertama yang dievaluasi
  --concurrency <N>    Jumlah permintaan paralel (bawaan: 2)
  --delay-ms <ms>      Jeda antar permintaan per worker dalam ms (bawaan: 300)
  --timeout-ms <ms>    Batas waktu per permintaan Gemini dalam ms (bawaan: GEMINI_TIMEOUT_MS atau 15000)
  --model <nama>       Override model Gemini (bawaan: GEMINI_MODEL atau gemini-3.5-flash-lite)
  --help, -h           Tampilkan bantuan ini
`)
}

function parseCliArgs(argv: readonly string[]): CliArgs {
  let mode: EvalMode | undefined
  let inputPath: string | undefined
  let outDir: string | undefined
  let resume = false
  let dryRun = false
  let limit: number | undefined
  let concurrency = 2
  let delayMs = 300
  let timeoutMs: number | undefined
  let model: string | undefined

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      printUsage()
      process.exit(0)
    } else if (arg === '--mode') {
      const val = argv[++i]
      if (val !== 'dev' && val !== 'test') {
        throw new Error(`Nilai --mode harus 'dev' atau 'test', diterima: ${val ?? '(kosong)'}`)
      }
      mode = val
    } else if (arg === '--input') {
      inputPath = argv[++i]
    } else if (arg === '--out-dir') {
      outDir = argv[++i]
    } else if (arg === '--resume') {
      resume = true
    } else if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--limit') {
      limit = Number(argv[++i])
      if (!Number.isInteger(limit) || limit <= 0) {
        throw new Error('--limit harus bilangan bulat positif')
      }
    } else if (arg === '--concurrency') {
      concurrency = Number(argv[++i])
      if (!Number.isInteger(concurrency) || concurrency <= 0) {
        throw new Error('--concurrency harus bilangan bulat positif')
      }
    } else if (arg === '--delay-ms') {
      delayMs = Number(argv[++i])
      if (!Number.isInteger(delayMs) || delayMs < 0) {
        throw new Error('--delay-ms harus bilangan bulat >= 0')
      }
    } else if (arg === '--timeout-ms') {
      timeoutMs = Number(argv[++i])
      if (!Number.isInteger(timeoutMs) || timeoutMs < 1000) {
        throw new Error('--timeout-ms harus bilangan bulat >= 1000')
      }
    } else if (arg === '--model') {
      model = argv[++i]
    } else if (arg === '--') {
      continue
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}`)
    }
  }

  if (!mode) {
    throw new Error('Argumen wajib --mode <dev|test> belum diberikan. Gunakan --help untuk melihat contoh.')
  }

  const defaultInput =
    mode === 'dev'
      ? path.join(DEFAULT_WA_ROOT, 'final', 'dev_prompt.csv')
      : path.join(DEFAULT_WA_ROOT, 'final', 'ground_truth_200.csv')
  const defaultOutDir = path.join(DEFAULT_WA_ROOT, `eval-${mode}`)

  return {
    mode,
    inputPath: inputPath ?? defaultInput,
    outDir: outDir ?? defaultOutDir,
    resume,
    dryRun,
    limit,
    concurrency,
    delayMs,
    timeoutMs,
    model,
  }
}

async function main(): Promise<void> {
  const args = parseCliArgs(process.argv.slice(2))
  const repoRoot = path.resolve(import.meta.dirname, '..', '..')

  console.log(`=== Evaluasi Luring Triase LLM (mode=${args.mode}${args.dryRun ? ', dry-run' : ''}) ===`)
  console.log(`  Masukan : ${args.inputPath}`)
  console.log(`  Keluaran: ${args.outDir}`)

  const result = await runOfflineEval({
    mode: args.mode,
    inputPath: args.inputPath,
    outDir: args.outDir,
    repoRoot,
    resume: args.resume,
    dryRun: args.dryRun,
    limit: args.limit,
    concurrency: args.concurrency,
    delayMs: args.delayMs,
    timeoutMs: args.timeoutMs,
    model: args.model,
    onProgress: (done, total, rec) => {
      const label =
        rec.status === 'ok'
          ? `${rec.predKategori}/${rec.predPrioritas} (${rec.latencyMs}ms)`
          : `FALLBACK:${rec.errorCode ?? 'ERR'}`
      if (done === total || done % 10 === 0 || rec.status === 'fallback') {
        console.log(`  [${done}/${total}] ${rec.idTiket} -> ${label}`)
      }
    },
  })

  const { summary } = result
  console.log('\n=== Ringkasan Evaluasi ===')
  console.log(`  Model             : ${summary.modelName}`)
  console.log(`  Sampel diproses   : ${summary.evaluatedCount}/${summary.totalSamples} (reused=${result.reusedFromCheckpoint}, baru=${result.executedNow}, fallback=${summary.fallbackCount})`)
  console.log(`  Klarifikasi dipicu: ${summary.clarificationTriggeredCount}/${summary.evaluatedCount} (${formatIdPercent(summary.clarificationRate)})`)
  console.log(`  Latensi (ms)      : mean=${summary.latencyMeanMs}, p50=${summary.latencyP50Ms}, p95=${summary.latencyP95Ms}, max=${summary.latencyMaxMs}`)

  if (summary.metrics) {
    for (const key of ['kategori', 'dampak', 'urgensi', 'prioritas'] as const) {
      const m = summary.metrics[key]
      const qwkText = m.qwk !== null ? `, QWK=${formatIdDecimal(m.qwk)}` : ''
      console.log(
        `  - ${m.label.padEnd(18)}: acc=${formatIdPercent(m.accuracy)}, macro-F1=${formatIdDecimal(m.macroF1)}, kappa=${formatIdDecimal(m.cohenKappa)}${qwkText}`,
      )
    }
  }

  console.log(`  Laporan Markdown  : ${result.paths.reportMd}`)
  console.log(`  Prediksi CSV      : ${result.paths.predictionsCsv}`)
  console.log(`  Ketidakcocokan CSV: ${result.paths.mismatchesCsv}`)
}

main().catch((err) => {
  console.error('[GALAT EVAL]', err instanceof Error ? err.message : err)
  process.exit(1)
})
