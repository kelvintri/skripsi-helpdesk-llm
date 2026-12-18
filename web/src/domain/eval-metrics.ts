import {
  IMPACT_LEVELS,
  TICKET_CATEGORIES,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from './triage'

export const ORDINAL_PRIO_LABELS = ['P4', 'P3', 'P2', 'P1'] as const

export interface PerClassMetrics {
  tp: number
  gtCount: number
  predCount: number
  precision: number
  recall: number
  f1: number
}

export interface DimensionMetrics {
  label: string
  scale: 'nominal' | 'ordinal'
  labels: string[]
  n: number
  agreed: number
  disagreed: number
  accuracy: number
  macroF1: number
  cohenKappa: number
  qwk: number | null
  interpretation: string
  distGt: Record<string, number>
  distPred: Record<string, number>
  perClass: Record<string, PerClassMetrics>
  confusionMatrix: number[][]
  diffIds: string[]
}

export interface TriageEvalRecord {
  idTiket: string
  pesanLaporan: string
  status: 'ok' | 'fallback'
  modelName: string
  latencyMs: number
  errorCode?: string | null
  errorMessage?: string | null
  predKategori?: TicketCategory | null
  predDampak?: ImpactLevel | null
  predUrgensi?: UrgencyLevel | null
  predPrioritas?: PriorityLevel | null
  predButuhKlarifikasi?: boolean | null
  predPertanyaanKlarifikasi?: string | null
  predRingkasan?: string | null
  predAlasan?: string | null
  gtKategori?: TicketCategory | null
  gtDampak?: ImpactLevel | null
  gtUrgensi?: UrgencyLevel | null
  gtPrioritas?: PriorityLevel | null
}

export interface EvaluationMetricsBlock {
  kategori: DimensionMetrics
  dampak: DimensionMetrics
  urgensi: DimensionMetrics
  prioritas: DimensionMetrics
}

export interface EvaluationSummary {
  mode: 'dev' | 'test'
  modelName: string
  generatedAt: string
  totalSamples: number
  evaluatedCount: number
  fallbackCount: number
  fallbackRate: number
  clarificationTriggeredCount: number
  clarificationRate: number
  latencyMeanMs: number
  latencyP50Ms: number
  latencyP95Ms: number
  latencyMaxMs: number
  hasGroundTruth: boolean
  exactAllAgreed: number | null
  exactAllAgreedPct: number | null
  predDistributions: {
    kategori: Record<string, number>
    dampak: Record<string, number>
    urgensi: Record<string, number>
    prioritas: Record<string, number>
  }
  metrics: EvaluationMetricsBlock | null
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

export function formatIdDecimal(value: number, digits = 4): string {
  return value.toFixed(digits).replace('.', ',')
}

export function formatIdPercent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits).replace('.', ',')}%`
}

export function computeConfusionMatrix(
  yTrue: readonly string[],
  yPred: readonly string[],
  labels: readonly string[],
): number[][] {
  if (yTrue.length !== yPred.length) {
    throw new RangeError('Panjang yTrue dan yPred harus sama')
  }
  const indexMap = new Map<string, number>(labels.map((lab, i) => [lab, i]))
  const k = labels.length
  const matrix = Array.from({ length: k }, () => Array<number>(k).fill(0))

  for (let idx = 0; idx < yTrue.length; idx += 1) {
    const row = indexMap.get(yTrue[idx])
    const col = indexMap.get(yPred[idx])
    if (row === undefined || col === undefined) {
      throw new RangeError(
        `Label di luar himpunan valid pada indeks ${idx}: (${yTrue[idx]}, ${yPred[idx]})`,
      )
    }
    matrix[row][col] += 1
  }
  return matrix
}

export function computeAccuracy(
  yTrue: readonly string[],
  yPred: readonly string[],
): number {
  if (yTrue.length !== yPred.length) {
    throw new RangeError('Panjang yTrue dan yPred harus sama')
  }
  if (yTrue.length === 0) return 0
  let correct = 0
  for (let i = 0; i < yTrue.length; i += 1) {
    if (yTrue[i] === yPred[i]) correct += 1
  }
  return correct / yTrue.length
}

export function computeMacroF1(
  yTrue: readonly string[],
  yPred: readonly string[],
  labels: readonly string[],
): { macroF1: number; perClass: Record<string, PerClassMetrics> } {
  if (yTrue.length !== yPred.length) {
    throw new RangeError('Panjang yTrue dan yPred harus sama')
  }
  const perClass: Record<string, PerClassMetrics> = {}
  const f1Scores: number[] = []

  for (const label of labels) {
    let tp = 0
    let fp = 0
    let fn = 0
    for (let i = 0; i < yTrue.length; i += 1) {
      const a = yTrue[i]
      const b = yPred[i]
      if (a === label && b === label) tp += 1
      else if (a !== label && b === label) fp += 1
      else if (a === label && b !== label) fn += 1
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0
    const f1 = 2 * tp + fp + fn > 0 ? (2 * tp) / (2 * tp + fp + fn) : 0
    perClass[label] = {
      tp,
      gtCount: tp + fn,
      predCount: tp + fp,
      precision: round4(precision),
      recall: round4(recall),
      f1: round4(f1),
    }
    f1Scores.push(f1)
  }

  const macroF1 =
    f1Scores.length > 0
      ? f1Scores.reduce((acc, v) => acc + v, 0) / f1Scores.length
      : 0
  return { macroF1, perClass }
}

export function computeCohenKappa(
  yTrue: readonly string[],
  yPred: readonly string[],
  labels: readonly string[],
): number {
  const n = yTrue.length
  if (n !== yPred.length) {
    throw new RangeError('Panjang yTrue dan yPred harus sama')
  }
  if (n === 0) return 0

  const po = computeAccuracy(yTrue, yPred)
  let pe = 0
  for (const label of labels) {
    let c1 = 0
    let c2 = 0
    for (let i = 0; i < n; i += 1) {
      if (yTrue[i] === label) c1 += 1
      if (yPred[i] === label) c2 += 1
    }
    pe += (c1 / n) * (c2 / n)
  }
  if (Math.abs(1 - pe) < 1e-12) return 1
  return (po - pe) / (1 - pe)
}

export function computeQuadraticWeightedKappa(
  yTrue: readonly string[],
  yPred: readonly string[],
  orderedLabels: readonly string[],
): number {
  const n = yTrue.length
  const k = orderedLabels.length
  if (n !== yPred.length) {
    throw new RangeError('Panjang yTrue dan yPred harus sama')
  }
  if (n === 0 || k < 2) return 0

  const matrix = computeConfusionMatrix(yTrue, yPred, orderedLabels)
  const h1 = Array<number>(k).fill(0)
  const h2 = Array<number>(k).fill(0)
  for (let i = 0; i < k; i += 1) {
    for (let j = 0; j < k; j += 1) {
      h1[i] += matrix[i][j]
      h2[j] += matrix[i][j]
    }
  }

  const denomScale = (k - 1) ** 2
  let num = 0
  let den = 0
  for (let i = 0; i < k; i += 1) {
    for (let j = 0; j < k; j += 1) {
      const weight = ((i - j) ** 2) / denomScale
      const expected = (h1[i] * h2[j]) / n
      num += weight * matrix[i][j]
      den += weight * expected
    }
  }

  if (Math.abs(den) < 1e-12) return 1
  return 1 - num / den
}

export function classifyLandisKoch(kappa: number): string {
  if (kappa < 0) return 'Poor (< 0,00)'
  if (kappa <= 0.2) return 'Slight (0,00-0,20)'
  if (kappa <= 0.4) return 'Fair (0,21-0,40)'
  if (kappa <= 0.6) return 'Moderate (0,41-0,60)'
  if (kappa <= 0.8) return 'Substantial (0,61-0,80)'
  return 'Almost Perfect (0,81-1,00)'
}

function countDistribution(
  values: readonly string[],
  labels: readonly string[],
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const label of labels) counts[label] = 0
  for (const v of values) {
    if (v in counts) counts[v] += 1
  }
  return counts
}

function computePercentile(sortedAsc: readonly number[], p: number): number {
  if (sortedAsc.length === 0) return 0
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1),
  )
  return sortedAsc[idx]
}

function evaluateDimension(params: {
  label: string
  scale: 'nominal' | 'ordinal'
  labels: readonly string[]
  ids: readonly string[]
  yTrue: readonly string[]
  yPred: readonly string[]
}): DimensionMetrics {
  const { label, scale, labels, ids, yTrue, yPred } = params
  const n = ids.length
  const acc = computeAccuracy(yTrue, yPred)
  const { macroF1, perClass } = computeMacroF1(yTrue, yPred, labels)
  const kappa = computeCohenKappa(yTrue, yPred, labels)
  const qwk =
    scale === 'ordinal'
      ? computeQuadraticWeightedKappa(yTrue, yPred, labels)
      : null
  const cm = computeConfusionMatrix(yTrue, yPred, labels)
  const diffIds: string[] = []
  let agreed = 0
  for (let i = 0; i < n; i += 1) {
    if (yTrue[i] === yPred[i]) agreed += 1
    else diffIds.push(ids[i])
  }
  const primaryKappa = qwk ?? kappa

  return {
    label,
    scale,
    labels: [...labels],
    n,
    agreed,
    disagreed: n - agreed,
    accuracy: round4(acc),
    macroF1: round4(macroF1),
    cohenKappa: round4(kappa),
    qwk: qwk !== null ? round4(qwk) : null,
    interpretation: classifyLandisKoch(primaryKappa),
    distGt: countDistribution(yTrue, labels),
    distPred: countDistribution(yPred, labels),
    perClass,
    confusionMatrix: cm,
    diffIds,
  }
}

export function evaluateTriagePredictions(params: {
  mode: 'dev' | 'test'
  modelName: string
  records: readonly TriageEvalRecord[]
  generatedAt?: string
}): EvaluationSummary {
  const { mode, modelName, records } = params
  const totalSamples = records.length
  const okRecords = records.filter(
    (r) =>
      r.status === 'ok' &&
      r.predKategori &&
      r.predDampak &&
      r.predUrgensi &&
      r.predPrioritas,
  )
  const evaluatedCount = okRecords.length
  const fallbackCount = totalSamples - evaluatedCount
  const fallbackRate = totalSamples > 0 ? round4(fallbackCount / totalSamples) : 0

  const clarificationTriggeredCount = okRecords.filter(
    (r) => r.predButuhKlarifikasi === true,
  ).length
  const clarificationRate =
    evaluatedCount > 0
      ? round4(clarificationTriggeredCount / evaluatedCount)
      : 0

  const latencies = records
    .map((r) => r.latencyMs)
    .filter((ms) => Number.isFinite(ms) && ms >= 0)
    .sort((a, b) => a - b)

  const latencyMeanMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0
  const latencyP50Ms = Math.round(computePercentile(latencies, 50))
  const latencyP95Ms = Math.round(computePercentile(latencies, 95))
  const latencyMaxMs =
    latencies.length > 0 ? Math.round(latencies[latencies.length - 1]) : 0

  const predDistributions = {
    kategori: countDistribution(
      okRecords.map((r) => r.predKategori!),
      TICKET_CATEGORIES,
    ),
    dampak: countDistribution(
      okRecords.map((r) => r.predDampak!),
      IMPACT_LEVELS,
    ),
    urgensi: countDistribution(
      okRecords.map((r) => r.predUrgensi!),
      IMPACT_LEVELS,
    ),
    prioritas: countDistribution(
      okRecords.map((r) => r.predPrioritas!),
      ORDINAL_PRIO_LABELS,
    ),
  }

  const scoredRecords = okRecords.filter(
    (r) => r.gtKategori && r.gtDampak && r.gtUrgensi && r.gtPrioritas,
  )
  const hasGroundTruth = scoredRecords.length > 0

  let metrics: EvaluationMetricsBlock | null = null
  let exactAllAgreed: number | null = null
  let exactAllAgreedPct: number | null = null

  if (hasGroundTruth) {
    const ids = scoredRecords.map((r) => r.idTiket)
    metrics = {
      kategori: evaluateDimension({
        label: 'Kategori',
        scale: 'nominal',
        labels: TICKET_CATEGORIES,
        ids,
        yTrue: scoredRecords.map((r) => r.gtKategori!),
        yPred: scoredRecords.map((r) => r.predKategori!),
      }),
      dampak: evaluateDimension({
        label: 'Dampak',
        scale: 'ordinal',
        labels: IMPACT_LEVELS,
        ids,
        yTrue: scoredRecords.map((r) => r.gtDampak!),
        yPred: scoredRecords.map((r) => r.predDampak!),
      }),
      urgensi: evaluateDimension({
        label: 'Urgensi',
        scale: 'ordinal',
        labels: IMPACT_LEVELS,
        ids,
        yTrue: scoredRecords.map((r) => r.gtUrgensi!),
        yPred: scoredRecords.map((r) => r.predUrgensi!),
      }),
      prioritas: evaluateDimension({
        label: 'Prioritas (ITIL 4)',
        scale: 'ordinal',
        labels: ORDINAL_PRIO_LABELS,
        ids,
        yTrue: scoredRecords.map((r) => r.gtPrioritas!),
        yPred: scoredRecords.map((r) => r.predPrioritas!),
      }),
    }

    let exact = 0
    for (const r of scoredRecords) {
      if (
        r.predKategori === r.gtKategori &&
        r.predDampak === r.gtDampak &&
        r.predUrgensi === r.gtUrgensi &&
        r.predPrioritas === r.gtPrioritas
      ) {
        exact += 1
      }
    }
    exactAllAgreed = exact
    exactAllAgreedPct = round4(exact / scoredRecords.length)
  }

  return {
    mode,
    modelName,
    generatedAt: params.generatedAt ?? new Date().toISOString(),
    totalSamples,
    evaluatedCount,
    fallbackCount,
    fallbackRate,
    clarificationTriggeredCount,
    clarificationRate,
    latencyMeanMs,
    latencyP50Ms,
    latencyP95Ms,
    latencyMaxMs,
    hasGroundTruth,
    exactAllAgreed,
    exactAllAgreedPct,
    predDistributions,
    metrics,
  }
}

export function renderEvaluationMarkdown(summary: EvaluationSummary): string {
  const title =
    summary.mode === 'test'
      ? '# Laporan Evaluasi Luring Triase LLM (Data Uji)'
      : '# Laporan Kalibrasi Luring Triase LLM (Data Dev)'

  const lines: string[] = [
    title,
    '',
    `- **Model Gemini:** \`${summary.modelName}\``,
    `- **Waktu eksekusi:** ${summary.generatedAt}`,
    `- **Total sampel:** ${summary.totalSamples} (berhasil ${summary.evaluatedCount}, *fallback* ${summary.fallbackCount} / ${formatIdPercent(summary.fallbackRate)})`,
    `- **Pemicuan klarifikasi pesan pertama:** ${summary.clarificationTriggeredCount}/${summary.evaluatedCount} (${formatIdPercent(summary.clarificationRate)})`,
    `- **Latensi respons:** rata-rata ${summary.latencyMeanMs} ms, median ${summary.latencyP50Ms} ms, p95 ${summary.latencyP95Ms} ms, maks ${summary.latencyMaxMs} ms`,
  ]

  if (summary.hasGroundTruth && summary.exactAllAgreed !== null && summary.exactAllAgreedPct !== null) {
    lines.push(
      `- **Cocok penuh pada keempat dimensi (K/D/U/P):** ${summary.exactAllAgreed}/${summary.evaluatedCount} (${formatIdPercent(summary.exactAllAgreedPct)})`,
    )
  }

  lines.push('')

  if (summary.metrics) {
    lines.push(
      '## 1. Ringkasan Metrik Evaluasi LLM terhadap Ground Truth Pakar',
      '',
      '| Dimensi | Skala | Akurasi | *Macro*-F1 | Cohen\'s $\\kappa$ | QWK | Beda | Kategori Landis & Koch |',
      '|---|---|---:|---:|---:|---:|---:|---|',
    )
    const keys: Array<keyof EvaluationMetricsBlock> = [
      'kategori',
      'dampak',
      'urgensi',
      'prioritas',
    ]
    for (const key of keys) {
      const m = summary.metrics[key]
      const qwkCell = m.qwk !== null ? formatIdDecimal(m.qwk) : '-'
      lines.push(
        `| **${m.label}** | ${m.scale === 'nominal' ? 'Nominal' : 'Ordinal'} | ${formatIdPercent(m.accuracy)} (${m.agreed}/${m.n}) | ${formatIdDecimal(m.macroF1)} | ${formatIdDecimal(m.cohenKappa)} | ${qwkCell} | ${m.disagreed} | ${m.interpretation} |`,
      )
    }

    lines.push(
      '',
      '## 2. Matriks Kebingungan (*Confusion Matrix*)',
      '',
      'Baris menunjukkan label **Ground Truth Pakar**, kolom menunjukkan prediksi **LLM**.',
      '',
    )
    keys.forEach((key, idx) => {
      const m = summary.metrics![key]
      lines.push(`### 2.${idx + 1} ${m.label}`, '')
      lines.push(
        `| Ground Truth \\\\ Prediksi LLM | ${m.labels.join(' | ')} | Total GT |`,
      )
      lines.push(
        `|---|${m.labels.map(() => '---:').join('|')}|---:|`,
      )
      m.labels.forEach((lab, r) => {
        const row = m.confusionMatrix[r]
        const rowSum = row.reduce((a, b) => a + b, 0)
        lines.push(`| **${lab}** | ${row.join(' | ')} | **${rowSum}** |`)
      })
      const colTotals = m.labels.map((_, c) =>
        m.confusionMatrix.reduce((acc, row) => acc + row[c], 0),
      )
      lines.push(
        `| **Total LLM** | ${colTotals.map((t) => `**${t}**`).join(' | ')} | **${m.n}** |`,
        '',
      )
    })
  } else {
    lines.push(
      '## 1. Distribusi Prediksi LLM (Tanpa Ground Truth)',
      '',
      `- **Kategori:** ${JSON.stringify(summary.predDistributions.kategori)}`,
      `- **Dampak:** ${JSON.stringify(summary.predDistributions.dampak)}`,
      `- **Urgensi:** ${JSON.stringify(summary.predDistributions.urgensi)}`,
      `- **Prioritas (ITIL 4):** ${JSON.stringify(summary.predDistributions.prioritas)}`,
      '',
    )
  }

  return lines.join('\n')
}
