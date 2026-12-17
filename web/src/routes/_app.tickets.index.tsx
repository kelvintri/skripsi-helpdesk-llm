import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import {
  AlertTriangle,
  Clock,
  Inbox,
  RefreshCw,
  RotateCcw,
  Search,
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
import { Select } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  ticketStatusSchema,
  triageModeSchema,
  type TicketStatus,
  type TriageMode,
} from '@/domain/ticket'
import {
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  PRIORITY_LEVELS,
  priorityLevelSchema,
  TICKET_CATEGORIES,
  ticketCategorySchema,
  type PriorityLevel,
  type TicketCategory,
} from '@/domain/triage'
import { listTicketsFn } from '#/server/tickets/ticket-fn'
import type { ListTicketsResult } from '#/server/tickets/ticket-service'

export interface TicketQueueSearch {
  status?: TicketStatus
  prioritas?: PriorityLevel
  kategori?: TicketCategory
  triageMode?: TriageMode
  search?: string
}

function parseTicketQueueSearch(
  raw: Record<string, unknown>,
): TicketQueueSearch {
  const parsed: TicketQueueSearch = {}

  const statusResult = ticketStatusSchema.safeParse(raw.status)
  if (statusResult.success) {
    parsed.status = statusResult.data
  }

  const prioritasResult = priorityLevelSchema.safeParse(raw.prioritas)
  if (prioritasResult.success) {
    parsed.prioritas = prioritasResult.data
  }

  const kategoriResult = ticketCategorySchema.safeParse(raw.kategori)
  if (kategoriResult.success) {
    parsed.kategori = kategoriResult.data
  }

  const triageModeResult = triageModeSchema.safeParse(raw.triageMode)
  if (triageModeResult.success) {
    parsed.triageMode = triageModeResult.data
  }

  if (typeof raw.search === 'string') {
    const trimmed = raw.search.trim()
    if (trimmed.length > 0) {
      parsed.search = trimmed.slice(0, 120)
    }
  }

  return parsed
}

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Makassar',
})

function formatDateTimeId(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '-'
  }
  return dateTimeFormatter.format(date)
}

export const Route = createFileRoute('/_app/tickets/')({
  validateSearch: parseTicketQueueSearch,
  loaderDeps: ({ search }) => ({
    status: search.status,
    prioritas: search.prioritas,
    kategori: search.kategori,
    triageMode: search.triageMode,
    search: search.search,
  }),
  loader: async ({ deps }): Promise<ListTicketsResult> =>
    listTicketsFn({ data: deps }),
  component: TicketQueuePage,
})

function TicketQueuePage() {
  const router = useRouter()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const { items, summary } = Route.useLoaderData()

  const [searchInput, setSearchInput] = useState(search.search ?? '')
  const [refreshing, setRefreshing] = useState(false)

  // Sinkronkan kotak pencarian lokal apabila parameter URL berubah (mis. Reset Filter atau tombol Back)
  useEffect(() => {
    setSearchInput(search.search ?? '')
  }, [search.search])

  const hasActiveFilter = Boolean(
    search.status ||
      search.prioritas ||
      search.kategori ||
      search.triageMode ||
      search.search,
  )

  function updateFilters(patch: Partial<TicketQueueSearch>) {
    const merged: TicketQueueSearch = {
      ...search,
      ...patch,
    }
    const cleaned: TicketQueueSearch = {}
    if (merged.status) cleaned.status = merged.status
    if (merged.prioritas) cleaned.prioritas = merged.prioritas
    if (merged.kategori) cleaned.kategori = merged.kategori
    if (merged.triageMode) cleaned.triageMode = merged.triageMode
    if (merged.search && merged.search.trim().length > 0) {
      cleaned.search = merged.search.trim()
    }
    void navigate({ search: cleaned })
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    updateFilters({ search: searchInput.trim() || undefined })
  }

  function handleResetFilters() {
    setSearchInput('')
    void navigate({ search: {} })
  }

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await router.invalidate()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Antrean Tiket Helpdesk
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Daftar laporan gangguan TI PT XYZ terurut berdasarkan prioritas ITIL
            4 (P1 ke P4) dan waktu masuk terbaru.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start sm:self-auto"
          disabled={refreshing}
          onClick={handleRefresh}
        >
          <RefreshCw
            className={`size-4 ${refreshing ? 'animate-spin' : ''}`}
          />
          {refreshing ? 'Memuat...' : 'Muat Ulang'}
        </Button>
      </div>

      {/* Ringkasan KPI Antrean */}
      <section
        aria-label="Ringkasan antrean tiket"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <Card className="gap-2 py-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pb-0">
            <CardTitle className="text-xs font-medium text-slate-600">
              Terbuka
            </CardTitle>
            <Inbox className="size-4 text-blue-600" />
          </CardHeader>
          <CardContent className="px-4">
            <p className="text-2xl font-bold text-slate-900">{summary.open}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Menunggu penanganan
            </p>
          </CardContent>
        </Card>

        <Card className="gap-2 py-4">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pb-0">
            <CardTitle className="text-xs font-medium text-slate-600">
              Diproses
            </CardTitle>
            <Clock className="size-4 text-violet-600" />
          </CardHeader>
          <CardContent className="px-4">
            <p className="text-2xl font-bold text-slate-900">
              {summary.inProgress}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Sedang ditangani IT</p>
          </CardContent>
        </Card>

        <Card
          className={`gap-2 py-4 ${
            summary.p1Open > 0 ? 'border-red-300 bg-red-50/40' : ''
          }`}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pb-0">
            <CardTitle className="text-xs font-medium text-slate-600">
              Prioritas P1 Aktif
            </CardTitle>
            <AlertTriangle
              className={`size-4 ${
                summary.p1Open > 0 ? 'text-red-600' : 'text-slate-400'
              }`}
            />
          </CardHeader>
          <CardContent className="px-4">
            <p
              className={`text-2xl font-bold ${
                summary.p1Open > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {summary.p1Open}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Tiket kritis terbuka &amp; diproses
            </p>
          </CardContent>
        </Card>

        <Card
          className={`gap-2 py-4 ${
            summary.manualFallback > 0 ? 'border-amber-300 bg-amber-50/50' : ''
          }`}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pb-0">
            <CardTitle className="text-xs font-medium text-slate-600">
              Perlu Triase Manual
            </CardTitle>
            <Wrench
              className={`size-4 ${
                summary.manualFallback > 0 ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
          </CardHeader>
          <CardContent className="px-4">
            <p
              className={`text-2xl font-bold ${
                summary.manualFallback > 0 ? 'text-amber-800' : 'text-slate-900'
              }`}
            >
              {summary.manualFallback}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Fallback menunggu klasifikasi
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Bilah Pencarian & Filter */}
      <Card className="gap-4 py-4">
        <CardContent className="space-y-4 px-4">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                aria-label="Cari tiket"
                placeholder="Cari kode tiket, ringkasan masalah, nama pelapor, atau lokasi..."
                className="pl-9"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>
            <Button type="submit" size="default">
              Cari
            </Button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="filter-prioritas">Prioritas</Label>
              <Select
                id="filter-prioritas"
                value={search.prioritas ?? ''}
                onChange={(event) =>
                  updateFilters({
                    prioritas: (event.target.value || undefined) as
                      | PriorityLevel
                      | undefined,
                  })
                }
              >
                <option value="">Semua Prioritas</option>
                {PRIORITY_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {PRIORITY_LABELS[level]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-kategori">Kategori</Label>
              <Select
                id="filter-kategori"
                value={search.kategori ?? ''}
                onChange={(event) =>
                  updateFilters({
                    kategori: (event.target.value || undefined) as
                      | TicketCategory
                      | undefined,
                  })
                }
              >
                <option value="">Semua Kategori</option>
                {TICKET_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-status">Status</Label>
              <Select
                id="filter-status"
                value={search.status ?? ''}
                onChange={(event) =>
                  updateFilters({
                    status: (event.target.value || undefined) as
                      | TicketStatus
                      | undefined,
                  })
                }
              >
                <option value="">Semua Status</option>
                {TICKET_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {TICKET_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-mode">Mode Triase</Label>
              <Select
                id="filter-mode"
                value={search.triageMode ?? ''}
                onChange={(event) =>
                  updateFilters({
                    triageMode: (event.target.value || undefined) as
                      | TriageMode
                      | undefined,
                  })
                }
              >
                <option value="">Semua Mode</option>
                <option value="llm_auto">Triase LLM</option>
                <option value="manual_fallback">Perlu Triase Manual</option>
              </Select>
            </div>

            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!hasActiveFilter && searchInput.length === 0}
                onClick={handleResetFilters}
              >
                <RotateCcw className="size-4" />
                Reset Filter
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Antrean Tiket */}
      <Card className="gap-4 py-5">
        <CardHeader className="px-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Daftar Tiket</CardTitle>
              <CardDescription>
                Menampilkan {items.length} dari {summary.total} total tiket
                helpdesk.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-0 sm:px-5">
          {items.length === 0 ? (
            <div className="mx-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                {hasActiveFilter
                  ? 'Tidak ada tiket yang sesuai dengan filter yang dipilih.'
                  : 'Belum ada tiket masuk pada antrean helpdesk.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {hasActiveFilter
                  ? 'Ubah kata kunci pencarian atau tekan Reset Filter untuk menampilkan seluruh antrean.'
                  : 'Tiket baru yang dilaporkan karyawan melalui Bot Telegram akan muncul di sini secara otomatis.'}
              </p>
              {hasActiveFilter ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={handleResetFilters}
                >
                  <RotateCcw className="size-4" />
                  Reset Filter
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode Tiket</TableHead>
                  <TableHead>Prioritas</TableHead>
                  <TableHead className="min-w-44">Ringkasan Masalah</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Pelapor &amp; Lokasi</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Waktu Masuk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-nowrap">
                      <Link
                        to="/tickets/$ticketId"
                        params={{ ticketId: item.id }}
                        className="font-mono text-sm font-semibold text-slate-900 underline-offset-4 hover:text-blue-700 hover:underline"
                      >
                        {item.ticketCode}
                      </Link>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <PriorityBadge priority={item.prioritas} />
                    </TableCell>

                    <TableCell>
                      <Link
                        to="/tickets/$ticketId"
                        params={{ ticketId: item.id }}
                        className="line-clamp-2 font-medium text-slate-900 hover:text-blue-700 hover:underline"
                      >
                        {item.ringkasanMasalah}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <TriageModeBadge mode={item.triageMode} />
                        {item.isCorrected ? (
                          <Badge
                            variant="outline"
                            className="border-indigo-300 bg-indigo-50 text-indigo-800"
                          >
                            Dikoreksi
                          </Badge>
                        ) : null}
                        {item.assignedTo ? (
                          <span className="text-xs text-slate-500">
                            Petugas: {item.assignedTo.name}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <CategoryBadge category={item.kategori} />
                    </TableCell>

                    <TableCell>
                      <p className="font-medium text-slate-900">
                        {item.reporter.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.reporter.locationUnit}
                      </p>
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </TableCell>

                    <TableCell className="px-2.5 py-2.5 whitespace-nowrap text-xs text-slate-600">
                      {formatDateTimeId(item.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
