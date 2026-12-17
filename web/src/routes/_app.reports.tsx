import { Link, createFileRoute } from '@tanstack/react-router'
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Download,
  Filter,
  GitCompare,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Ticket,
  Wrench,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
  TriageModeBadge,
} from '@/components/TicketBadges'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { PriorityLevel, TicketCategory } from '@/domain/triage'
import { getServiceReportFn } from '#/server/reports/report-fn'
import type { ServiceReportResult } from '#/server/reports/report-service'

interface ReportsSearch {
  startDate?: string
  endDate?: string
}

type ReportsLoaderData =
  | {
      forbidden: true
      report: null
      errorMessage: null
    }
  | {
      forbidden: false
      report: ServiceReportResult | null
      errorMessage: string | null
    }

const ISO_DATE_SEARCH_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const CATEGORY_BAR_COLOR: Record<TicketCategory | 'unclassified', string> = {
  software: 'bg-blue-600',
  hardware: 'bg-violet-600',
  jaringan: 'bg-cyan-600',
  akun: 'bg-amber-600',
  printer: 'bg-slate-600',
  unclassified: 'bg-rose-500',
}

const PRIORITY_BAR_COLOR: Record<PriorityLevel, string> = {
  P1: 'bg-red-600',
  P2: 'bg-orange-500',
  P3: 'bg-amber-500',
  P4: 'bg-emerald-600',
}

function normalizeDateSearchValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return ISO_DATE_SEARCH_PATTERN.test(trimmed) ? trimmed : undefined
}

function formatDecimalId(value: number, fractionDigits: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}

function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null) return '—'
  if (minutes < 60) {
    const digits = Number.isInteger(minutes) ? 0 : 1
    return `${formatDecimalId(minutes, digits)} mnt`
  }

  let hours = Math.floor(minutes / 60)
  let remainingMinutes = Math.round(minutes % 60)
  if (remainingMinutes === 60) {
    hours += 1
    remainingMinutes = 0
  }

  if (remainingMinutes === 0) {
    return `${hours} jam`
  }
  return `${hours} jam ${remainingMinutes} mnt`
}

function formatDateTimeId(isoString: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(isoString))
}

function formatPeriodBadge(
  startDate: string | null,
  endDate: string | null,
): string {
  if (!startDate && !endDate) {
    return 'Semua Periode'
  }
  if (startDate && endDate) {
    return `${startDate} s.d. ${endDate}`
  }
  if (startDate) {
    return `Mulai ${startDate}`
  }
  return `Sampai ${endDate}`
}

function buildExportUrl(
  startDate: string | undefined,
  endDate: string | undefined,
): string {
  const params = new URLSearchParams()
  if (startDate) params.set('startDate', startDate)
  if (endDate) params.set('endDate', endDate)
  const query = params.toString()
  return query ? `/api/reports/export?${query}` : '/api/reports/export'
}

export const Route = createFileRoute('/_app/reports')({
  validateSearch: (search: Record<string, unknown>): ReportsSearch => ({
    startDate: normalizeDateSearchValue(search.startDate),
    endDate: normalizeDateSearchValue(search.endDate),
  }),
  loaderDeps: ({ search }) => ({
    startDate: search.startDate,
    endDate: search.endDate,
  }),
  loader: async ({ context, deps }): Promise<ReportsLoaderData> => {
    // Hindari pemanggilan server function laporan bila peran bukan manager_it
    if (context.currentUser.role !== 'manager_it') {
      return {
        forbidden: true,
        report: null,
        errorMessage: null,
      }
    }

    try {
      const report = await getServiceReportFn({
        data: {
          startDate: deps.startDate,
          endDate: deps.endDate,
        },
      })
      return {
        forbidden: false,
        report,
        errorMessage: null,
      }
    } catch (error) {
      return {
        forbidden: false,
        report: null,
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Gagal memuat data laporan layanan.',
      }
    }
  },
  component: ReportsPage,
})

function ReportsPage() {
  const { currentUser } = Route.useRouteContext()
  const search = Route.useSearch()
  const loaderData = Route.useLoaderData()
  const navigate = Route.useNavigate()

  const [startInput, setStartInput] = useState(search.startDate ?? '')
  const [endInput, setEndInput] = useState(search.endDate ?? '')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    setStartInput(search.startDate ?? '')
    setEndInput(search.endDate ?? '')
    setFormError(null)
  }, [search.startDate, search.endDate])

  if (currentUser.role !== 'manager_it' || loaderData.forbidden) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card className="border-red-200 bg-white">
          <CardHeader className="space-y-2">
            <div className="flex items-center gap-2 text-red-700">
              <ShieldAlert className="size-5" />
              <span className="text-xs font-semibold tracking-wider uppercase">
                Otorisasi Peran
              </span>
            </div>
            <CardTitle className="text-xl text-slate-900">
              Akses Ditolak (403)
            </CardTitle>
            <CardDescription className="text-slate-600">
              Halaman Laporan Layanan dan Ekspor CSV hanya dapat diakses oleh
              Kabag / Manager IT. Akun Anda saat ini terdaftar sebagai staf IT
              Support.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/tickets">Kembali ke Antrean Tiket</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const report = loaderData.report
  const exportUrl = buildExportUrl(search.startDate, search.endDate)

  function handleApplyFilter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (startInput && endInput && startInput > endInput) {
      setFormError('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.')
      return
    }

    setFormError(null)
    void navigate({
      search: {
        startDate: startInput || undefined,
        endDate: endInput || undefined,
      },
    })
  }

  function handleResetFilter() {
    setStartInput('')
    setEndInput('')
    setFormError(null)
    void navigate({
      search: {},
    })
  }

  const pairedChangedPct =
    report && report.pairedClarificationCount > 0
      ? (report.pairedPriorityChangedCount / report.pairedClarificationCount) *
        100
      : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-slate-500">
            <BarChart3 className="size-4" />
            <span className="text-xs font-semibold tracking-wider uppercase">
              Kabag / Manager IT
            </span>
          </div>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Laporan Layanan Helpdesk
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Rekapitulasi performa triase LLM, distribusi kategori layanan,
            prioritas ITIL 4, serta data snapshot berpasangan untuk evaluasi.
          </p>
        </div>

        <Button asChild className="shrink-0">
          <a href={exportUrl} download="laporan-helpdesk-ptxyz.csv">
            <Download className="size-4" />
            Ekspor CSV
          </a>
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Filter Periode Laporan</CardTitle>
              <CardDescription>
                Saring metrik dan berkas ekspor CSV berdasarkan tanggal masuk
                tiket.
              </CardDescription>
            </div>
            <Badge variant="secondary">
              {formatPeriodBadge(
                search.startDate ?? null,
                search.endDate ?? null,
              )}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleApplyFilter}
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
          >
            <div className="w-full space-y-1.5 sm:max-w-52">
              <Label htmlFor="report-start-date">Tanggal Mulai</Label>
              <Input
                id="report-start-date"
                type="date"
                value={startInput}
                onChange={(event) => setStartInput(event.target.value)}
              />
            </div>

            <div className="w-full space-y-1.5 sm:max-w-52">
              <Label htmlFor="report-end-date">Tanggal Akhir</Label>
              <Input
                id="report-end-date"
                type="date"
                value={endInput}
                onChange={(event) => setEndInput(event.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" variant="default">
                <Filter className="size-4" />
                Terapkan Filter
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleResetFilter}
                disabled={!startInput && !endInput && !search.startDate && !search.endDate}
              >
                <RotateCcw className="size-4" />
                Reset
              </Button>
            </div>
          </form>

          {formError ? (
            <div
              role="alert"
              className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {formError}
            </div>
          ) : null}

          {loaderData.errorMessage ? (
            <div
              role="alert"
              className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {loaderData.errorMessage}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {report ? (
        <>
          <section
            aria-label="Ringkasan indikator layanan"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <Card className="gap-2 py-4">
              <CardHeader className="px-4">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Total Tiket</span>
                  <Ticket className="size-4" />
                </div>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {report.totalTickets}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 text-xs text-slate-500">
                Terbuka {report.openCount} · Diproses {report.inProgressCount} ·
                Selesai {report.resolvedCount} · Batal {report.cancelledCount}
              </CardContent>
            </Card>

            <Card className="gap-2 py-4">
              <CardHeader className="px-4">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">
                    Rata-rata Penyelesaian
                  </span>
                  <Clock className="size-4" />
                </div>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {formatDurationMinutes(report.avgResolutionMinutes)}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 text-xs text-slate-500">
                {report.resolvedCount > 0
                  ? `Berdasarkan ${report.resolvedCount} tiket selesai`
                  : 'Belum ada tiket berstatus selesai'}
              </CardContent>
            </Card>

            <Card className="gap-2 py-4">
              <CardHeader className="px-4">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">
                    Rasio Koreksi Petugas
                  </span>
                  <Wrench className="size-4" />
                </div>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {formatDecimalId(report.correctionRatePct, 1)}%
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 text-xs text-slate-500">
                {report.correctedCount} dari {report.totalTickets} tiket
                dikoreksi
              </CardContent>
            </Card>

            <Card className="gap-2 py-4">
              <CardHeader className="px-4">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">
                    Rata-rata Klarifikasi
                  </span>
                  <MessageSquare className="size-4" />
                </div>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {formatDecimalId(report.avgClarificationRounds, 2)}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 text-xs text-slate-500">
                Putaran klarifikasi per tiket (maks. 2)
              </CardContent>
            </Card>

            <Card className="gap-2 py-4">
              <CardHeader className="px-4">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">
                    Tiket Fallback Manual
                  </span>
                  <AlertTriangle className="size-4 text-amber-600" />
                </div>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {report.manualFallbackCount}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 text-xs text-slate-500">
                {report.manualFallbackCount > 0
                  ? 'Masuk lewat cadangan saat galat LLM'
                  : 'Seluruh tiket ditriase otomatis'}
              </CardContent>
            </Card>
          </section>

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Distribusi 5 Kategori Layanan
                </CardTitle>
                <CardDescription>
                  Sebaran tiket pada kategori operasional{' '}
                  <span className="italic">Software</span>,{' '}
                  <span className="italic">Hardware</span>, Jaringan, Akun, dan{' '}
                  <span className="italic">Printer</span>.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.byCategory.map((item) => (
                  <div key={item.kategori} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        {item.label}
                      </span>
                      <span className="text-slate-600">
                        {item.count} tiket ({formatDecimalId(item.percentage, 1)}
                        %)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${CATEGORY_BAR_COLOR[item.kategori]}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, item.percentage))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Sebaran Level Prioritas ITIL 4
                </CardTitle>
                <CardDescription>
                  Hasil perhitungan deterministik matriks Dampak × Urgensi (P1
                  Kritis hingga P4 Rendah).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.byPriority.map((item) => (
                  <div key={item.prioritas} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <PriorityBadge priority={item.prioritas} />
                      <span className="text-slate-600">
                        {item.count} tiket ({formatDecimalId(item.percentage, 1)}
                        %)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${PRIORITY_BAR_COLOR[item.prioritas]}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, item.percentage))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-slate-800">
                <GitCompare className="size-4" />
                <CardTitle className="text-base">
                  Ringkasan Evaluasi Klarifikasi Berpasangan
                </CardTitle>
              </div>
              <CardDescription>
                Perbandingan hasil triase pesan pertama (
                <code className="text-xs">first_message</code>) terhadap hasil
                pascaklarifikasi (
                <code className="text-xs">post_clarification</code>) yang siap
                diekspor ke CSV untuk analisis evaluasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Tiket dengan Snapshot Berpasangan
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {report.pairedClarificationCount}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Tiket yang memiliki pasangan rekaman triase sebelum dan
                  sesudah pertanyaan klarifikasi.
                </p>
              </div>

              <div className="rounded-lg border bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500">
                  Perubahan Prioritas Pascaklarifikasi
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">
                  {report.pairedPriorityChangedCount}{' '}
                  <span className="text-sm font-normal text-slate-600">
                    ({formatDecimalId(pairedChangedPct, 1)}% dari berpasangan)
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Jumlah tiket yang level prioritas ITIL-nya berubah setelah
                  pelapor menjawab klarifikasi.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Rekapitulasi Tabel Tiket
                  </CardTitle>
                  <CardDescription>
                    Daftar tiket dalam periode terpilih beserta status, mode
                    triase, dan durasi penyelesaian.
                  </CardDescription>
                </div>
                <Badge variant="outline">
                  {report.recentTickets.length} tiket
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {report.recentTickets.length === 0 ? (
                <div className="rounded-lg border border-dashed py-10 text-center text-sm text-slate-500">
                  Tidak ada tiket pada rentang periode yang dipilih.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode Tiket</TableHead>
                      <TableHead>Waktu Masuk</TableHead>
                      <TableHead>Pelapor &amp; Lokasi</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead>Prioritas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Triase &amp; Klarifikasi</TableHead>
                      <TableHead className="text-right">
                        Waktu Selesai
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.recentTickets.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                          <Link
                            to="/tickets/$ticketId"
                            params={{ ticketId: row.id }}
                            className="text-slate-900 underline-offset-4 hover:underline"
                          >
                            {row.ticketCode}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-slate-600">
                          {formatDateTimeId(row.createdAt)}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-slate-900">
                            {row.reporterName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {row.locationUnit}
                          </p>
                        </TableCell>
                        <TableCell>
                          <CategoryBadge category={row.kategori} />
                        </TableCell>
                        <TableCell>
                          <PriorityBadge priority={row.prioritas} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={row.status} />
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TriageModeBadge mode={row.triageMode} />
                            <Badge variant="outline" className="text-xs">
                              {row.jumlahKlarifikasi}x klarifikasi
                            </Badge>
                            {row.isCorrected ? (
                              <Badge
                                variant="outline"
                                className="border-indigo-300 bg-indigo-50 text-xs text-indigo-800"
                              >
                                Dikoreksi
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs whitespace-nowrap text-slate-700">
                          {formatDurationMinutes(row.resolutionMinutes)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  )
}
