import { describe, expect, it } from 'vitest'

import {
  ORDINAL_PRIO_LABELS,
  classifyLandisKoch,
  computeAccuracy,
  computeCohenKappa,
  computeConfusionMatrix,
  computeMacroF1,
  computeQuadraticWeightedKappa,
  evaluateTriagePredictions,
  renderEvaluationMarkdown,
  type TriageEvalRecord,
} from './eval-metrics'
import { IMPACT_LEVELS, TICKET_CATEGORIES } from './triage'

describe('Metrik Evaluasi Triase (Persamaan 2.1, 2.2, 2.3, 3.1)', () => {
  it('menghitung akurasi, kappa, dan QWK bernilai 1,0 pada kecocokan sempurna', () => {
    const labels = ['Rendah', 'Sedang', 'Tinggi', 'Rendah', 'Sedang']
    expect(computeAccuracy(labels, labels)).toBe(1)
    expect(computeCohenKappa(labels, labels, IMPACT_LEVELS)).toBeCloseTo(1, 6)
    expect(
      computeQuadraticWeightedKappa(labels, labels, IMPACT_LEVELS),
    ).toBeCloseTo(1, 6)
  })

  it('memberi penalti kuadratik lebih berat untuk selisih jarak 2 dibanding jarak 1', () => {
    const yTrue = ['Rendah', 'Rendah', 'Sedang', 'Sedang', 'Tinggi', 'Tinggi']
    const yAdj = ['Sedang', 'Rendah', 'Sedang', 'Sedang', 'Tinggi', 'Tinggi']
    const yFar = ['Tinggi', 'Rendah', 'Sedang', 'Sedang', 'Tinggi', 'Tinggi']

    const qwkAdj = computeQuadraticWeightedKappa(yTrue, yAdj, IMPACT_LEVELS)
    const qwkFar = computeQuadraticWeightedKappa(yTrue, yFar, IMPACT_LEVELS)
    expect(qwkAdj).toBeGreaterThan(qwkFar)

    expect(qwkAdj).toBeCloseTo(
      computeQuadraticWeightedKappa(yAdj, yTrue, IMPACT_LEVELS),
      10,
    )
    const f1Forward = computeMacroF1(yTrue, yAdj, IMPACT_LEVELS).macroF1
    const f1Reverse = computeMacroF1(yAdj, yTrue, IMPACT_LEVELS).macroF1
    expect(f1Forward).toBeCloseTo(f1Reverse, 10)
  })

  it('cocok sampai 4 angka desimal terhadap confusion matrix resmi Pakar 1 vs Pakar 2 (N=200)', () => {
    function expandPairs(
      labels: readonly string[],
      matrix: number[][],
    ): { y1: string[]; y2: string[] } {
      const y1: string[] = []
      const y2: string[] = []
      for (let i = 0; i < labels.length; i += 1) {
        for (let j = 0; j < labels.length; j += 1) {
          for (let c = 0; c < matrix[i][j]; c += 1) {
            y1.push(labels[i])
            y2.push(labels[j])
          }
        }
      }
      return { y1, y2 }
    }

    const kat = expandPairs(TICKET_CATEGORIES, [
      [100, 0, 0, 1, 0],
      [9, 40, 0, 1, 0],
      [0, 0, 8, 0, 0],
      [0, 0, 0, 7, 0],
      [0, 0, 0, 0, 34],
    ])
    expect(computeAccuracy(kat.y1, kat.y2)).toBeCloseTo(0.945, 4)
    expect(computeMacroF1(kat.y1, kat.y2, TICKET_CATEGORIES).macroF1).toBeCloseTo(
      0.9433,
      4,
    )
    expect(computeCohenKappa(kat.y1, kat.y2, TICKET_CATEGORIES)).toBeCloseTo(
      0.9144,
      4,
    )

    const dmp = expandPairs(IMPACT_LEVELS, [
      [173, 3, 0],
      [6, 16, 0],
      [0, 1, 1],
    ])
    expect(computeAccuracy(dmp.y1, dmp.y2)).toBeCloseTo(0.95, 4)
    expect(
      computeQuadraticWeightedKappa(dmp.y1, dmp.y2, IMPACT_LEVELS),
    ).toBeCloseTo(0.7929, 4)

    const urg = expandPairs(IMPACT_LEVELS, [
      [71, 3, 0],
      [11, 103, 0],
      [0, 0, 12],
    ])
    expect(computeAccuracy(urg.y1, urg.y2)).toBeCloseTo(0.93, 4)
    expect(
      computeQuadraticWeightedKappa(urg.y1, urg.y2, IMPACT_LEVELS),
    ).toBeCloseTo(0.8975, 4)

    const prio = expandPairs(ORDINAL_PRIO_LABELS, [
      [172, 3, 0, 0],
      [4, 12, 0, 0],
      [0, 1, 6, 0],
      [0, 0, 1, 1],
    ])
    expect(computeAccuracy(prio.y1, prio.y2)).toBeCloseTo(0.955, 4)
    expect(
      computeQuadraticWeightedKappa(prio.y1, prio.y2, ORDINAL_PRIO_LABELS),
    ).toBeCloseTo(0.9127, 4)
  })

  it('merangkum hasil evaluasi lengkap termasuk fallback, latensi p95, dan laporan Markdown', () => {
    const records: TriageEvalRecord[] = [
      {
        idTiket: 'WA-001',
        pesanLaporan: 'AutoCAD minta lisensi',
        status: 'ok',
        modelName: 'gemini-2.5-flash',
        latencyMs: 420,
        predKategori: 'software',
        predDampak: 'Rendah',
        predUrgensi: 'Sedang',
        predPrioritas: 'P4',
        predButuhKlarifikasi: true,
        gtKategori: 'software',
        gtDampak: 'Rendah',
        gtUrgensi: 'Sedang',
        gtPrioritas: 'P4',
      },
      {
        idTiket: 'WA-002',
        pesanLaporan: 'Printer A3 paper jam saat cetak tender',
        status: 'ok',
        modelName: 'gemini-2.5-flash',
        latencyMs: 850,
        predKategori: 'printer',
        predDampak: 'Sedang',
        predUrgensi: 'Tinggi',
        predPrioritas: 'P2',
        predButuhKlarifikasi: false,
        gtKategori: 'printer',
        gtDampak: 'Sedang',
        gtUrgensi: 'Tinggi',
        gtPrioritas: 'P2',
      },
      {
        idTiket: 'WA-003',
        pesanLaporan: 'Wi-Fi lantai 2 putus',
        status: 'fallback',
        modelName: 'gemini-2.5-flash',
        latencyMs: 15000,
        errorCode: 'TIMEOUT',
        errorMessage: 'Timeout',
        gtKategori: 'jaringan',
        gtDampak: 'Sedang',
        gtUrgensi: 'Sedang',
        gtPrioritas: 'P3',
      },
    ]

    const summary = evaluateTriagePredictions({
      mode: 'test',
      modelName: 'gemini-2.5-flash',
      records,
      generatedAt: '2026-12-18T08:00:00.000Z',
    })

    expect(summary.totalSamples).toBe(3)
    expect(summary.evaluatedCount).toBe(2)
    expect(summary.fallbackCount).toBe(1)
    expect(summary.clarificationTriggeredCount).toBe(1)
    expect(summary.clarificationRate).toBe(0.5)
    expect(summary.exactAllAgreed).toBe(2)
    expect(summary.exactAllAgreedPct).toBe(1)
    expect(summary.latencyP95Ms).toBe(15000)
    expect(summary.metrics?.kategori.accuracy).toBe(1)
    expect(classifyLandisKoch(0.9144)).toBe('Almost Perfect (0,81-1,00)')

    const md = renderEvaluationMarkdown(summary)
    expect(md).toContain('Laporan Evaluasi Luring Triase LLM')
    expect(md).toContain('100,0% (2/2)')
    expect(md).toContain('Matriks Kebingungan')
  })

  it('menolak label di luar himpunan saat menyusun confusion matrix', () => {
    expect(() =>
      computeConfusionMatrix(['software'], ['unknown'], TICKET_CATEGORIES),
    ).toThrow(RangeError)
  })
})
