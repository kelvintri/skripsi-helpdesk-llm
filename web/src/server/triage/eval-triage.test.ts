import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { createTriageRunner } from './triage-service'
import {
  assertEvalSafety,
  createDryRunMockCaller,
  loadCompletedCheckpointMap,
  loadEvalInputCsv,
  parseCsvRecords,
  runOfflineEval,
  serializeCsv,
} from './eval-runner'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

describe('Parser CSV dan Pagar Anti-Kebocoran Evaluasi', () => {
  it('mengurai CSV dengan BOM, baris ganda berpetik, dan tanda kutip ter-escape', () => {
    const csv =
      '\uFEFFid_tiket,pesan_laporan\r\n' +
      'DEV-001,"Sore Pak, saya [NAMA].\r\nTadi diarahkan ke IT untuk ""tambah ssd"""\r\n' +
      'DEV-002,"Pagi, printer error"\r\n'

    const parsed = parseCsvRecords(csv)
    expect(parsed).toHaveLength(2)
    expect(parsed[0].id_tiket).toBe('DEV-001')
    expect(parsed[0].pesan_laporan).toContain('\nTadi diarahkan ke IT untuk "tambah ssd"')
    expect(parsed[1].id_tiket).toBe('DEV-002')
  })

  it('menolak mode dev saat masukan berupa test_200/ground_truth atau memuat ID WA-', () => {
    expect(() =>
      assertEvalSafety({
        mode: 'dev',
        inputPath: 'D:\\wa-data\\final\\test_200.csv',
        outDir: 'D:\\wa-data\\eval-dev',
        rows: [{ idTiket: 'DEV-001', pesanLaporan: 'AutoCAD error' }],
      }),
    ).toThrow(/Pelanggaran isolasi data/)

    expect(() =>
      assertEvalSafety({
        mode: 'dev',
        inputPath: 'D:\\wa-data\\final\\dev_prompt.csv',
        outDir: 'D:\\wa-data\\eval-dev',
        rows: [{ idTiket: 'WA-001', pesanLaporan: 'AutoCAD error' }],
      }),
    ).toThrow(/WA-001/)
  })

  it('menolak outDir yang berada di dalam repositori git', () => {
    const repoRoot = makeTempDir('fake-repo-')
    const insideDir = path.join(repoRoot, 'web', 'eval-out')
    expect(() =>
      assertEvalSafety({
        mode: 'dev',
        inputPath: 'D:\\wa-data\\final\\dev_prompt.csv',
        outDir: insideDir,
        repoRoot,
        rows: [{ idTiket: 'DEV-001', pesanLaporan: 'AutoCAD error' }],
      }),
    ).toThrow(/repositori git/)
  })

  it('menolak mode test tanpa ground truth lengkap atau prioritas_gt inkonsisten', () => {
    const dir = makeTempDir('eval-bad-gt-')
    const badPrioCsv = path.join(dir, 'ground_truth_2.csv')
    fs.writeFileSync(
      badPrioCsv,
      serializeCsv(
        ['id_tiket', 'pesan_laporan', 'kategori_gt', 'dampak_gt', 'urgensi_gt', 'prioritas_gt'],
        [['WA-001', 'Wi-Fi mati', 'jaringan', 'Tinggi', 'Tinggi', 'P4']],
      ),
      'utf8',
    )
    expect(() => loadEvalInputCsv(badPrioCsv)).toThrow(/Inkonsistensi prioritas_gt/)

    const missingGtCsv = path.join(dir, 'test_2.csv')
    fs.writeFileSync(
      missingGtCsv,
      serializeCsv(['id_tiket', 'pesan_laporan'], [['WA-001', 'Wi-Fi mati']]),
      'utf8',
    )
    const rows = loadEvalInputCsv(missingGtCsv)
    expect(() =>
      assertEvalSafety({
        mode: 'test',
        inputPath: missingGtCsv,
        outDir: path.join(dir, 'out'),
        rows,
      }),
    ).toThrow(/ground truth lengkap/)
  })
})

describe('Eksekusi Evaluasi Luring, Checkpoint Resume, dan Laporan', () => {
  it('menjalankan mode test dengan pemulihan checkpoint JSONL setelah fallback parsial', async () => {
    const workDir = makeTempDir('eval-resume-')
    const gtCsv = path.join(workDir, 'ground_truth_3.csv')
    const outDir = path.join(workDir, 'out')

    fs.writeFileSync(
      gtCsv,
      serializeCsv(
        ['id_tiket', 'pesan_laporan', 'kategori_gt', 'dampak_gt', 'urgensi_gt', 'prioritas_gt'],
        [
          ['WA-001', 'Printer lantai 4 bergaris', 'printer', 'Sedang', 'Sedang', 'P3'],
          ['WA-002', 'Charger laptop konslet bau hangus', 'hardware', 'Rendah', 'Sedang', 'P4'],
          ['WA-003', 'Wi-Fi ruang rapat mati sekarang meeting', 'jaringan', 'Rendah', 'Tinggi', 'P3'],
        ],
      ),
      'utf8',
    )

    let run1Calls = 0
    const mockCaller = createDryRunMockCaller()
    const flakyRunner = createTriageRunner({
      model: 'test-model',
      maxRetries: 0,
      timeoutMs: 2000,
      caller: async (req) => {
        run1Calls += 1
        if (req.userPrompt.includes('Charger laptop konslet')) {
          throw new Error('Simulasi gangguan jaringan sementara')
        }
        return mockCaller(req)
      },
    })

    const res1 = await runOfflineEval({
      mode: 'test',
      inputPath: gtCsv,
      outDir,
      resume: false,
      concurrency: 1,
      delayMs: 0,
      runner: flakyRunner,
    })

    expect(run1Calls).toBe(3)
    expect(res1.summary.evaluatedCount).toBe(2)
    expect(res1.summary.fallbackCount).toBe(1)
    expect(fs.existsSync(res1.paths.checkpointJsonl)).toBe(true)

    fs.appendFileSync(res1.paths.checkpointJsonl, '{"idTiket":"WA-CORRUPT', 'utf8')

    let run2Calls = 0
    const healthyRunner = createTriageRunner({
      model: 'test-model',
      maxRetries: 0,
      timeoutMs: 2000,
      caller: async (req) => {
        run2Calls += 1
        return mockCaller(req)
      },
    })

    const res2 = await runOfflineEval({
      mode: 'test',
      inputPath: gtCsv,
      outDir,
      resume: true,
      concurrency: 1,
      delayMs: 0,
      runner: healthyRunner,
    })

    expect(run2Calls).toBe(1)
    expect(res2.reusedFromCheckpoint).toBe(2)
    expect(res2.executedNow).toBe(1)
    expect(res2.summary.evaluatedCount).toBe(3)
    expect(res2.summary.fallbackCount).toBe(0)
    expect(res2.summary.metrics?.kategori.accuracy).toBe(1)
    expect(fs.readFileSync(res2.paths.reportMd, 'utf8')).toContain(
      'Laporan Evaluasi Luring Triase LLM',
    )
    expect(fs.readFileSync(res2.paths.predictionsCsv, 'utf8')).toContain('WA-002')
  })

  it('menolak checkpoint JSONL yang korup di tengah berkas dan hanya mentoleransi baris terakhir terpotong', () => {
    const dir = makeTempDir('eval-corrupt-mid-')
    const cpPath = path.join(dir, 'checkpoint.jsonl')
    fs.writeFileSync(
      cpPath,
      [
        '{"idTiket":"WA-001","status":"ok","predKategori":"software"}',
        '{"idTiket":"BROKEN-MID',
        '{"idTiket":"WA-003","status":"ok","predKategori":"printer"}',
      ].join('\n'),
      'utf8',
    )
    expect(() => loadCompletedCheckpointMap(cpPath)).toThrow(/baris ke-2/)
  })
})
