import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  ClipboardEdit,
  GitCompare,
  History,
  MapPin,
  MessageSquare,
  Send,
  SlidersHorizontal,
  User as UserIcon,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'

import {
  CategoryBadge,
  LevelBadge,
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
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  canTransitionTicketStatus,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  USER_ROLE_LABELS,
  type TicketStatus,
  type TriageMessageTurn,
} from '@/domain/ticket'
import {
  CATEGORY_LABELS,
  computeItilPriority,
  IMPACT_LEVELS,
  TICKET_CATEGORIES,
  URGENCY_LEVELS,
  type ImpactLevel,
  type PriorityLevel,
  type TicketCategory,
  type UrgencyLevel,
} from '@/domain/triage'
import {
  correctTicketTriageFn,
  getTicketDetailFn,
  updateTicketStatusFn,
} from '#/server/tickets/ticket-fn'
import type {
  TicketCorrectionAuditItem,
  TicketDetailRecord,
  TicketDetailResult,
  TicketSnapshotItem,
  TicketStaffSummary,
} from '#/server/tickets/ticket-service'

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Makassar',
})

function formatDateTimeId(value: Date | string | null | undefined): string {
  if (!value) {
    return '-'
  }
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return '-'
  }
  return dateTimeFormatter.format(date)
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }
  return fallback
}

export const Route = createFileRoute('/_app/tickets/$ticketId')({
  loader: async ({ params }): Promise<TicketDetailResult | null> =>
    getTicketDetailFn({ data: { ticketId: params.ticketId } }),
  component: TicketDetailPage,
})

function TicketDetailPage() {
  const detail = Route.useLoaderData()

  if (!detail) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <AlertCircle className="size-5 text-red-600" />
              Tiket Tidak Ditemukan
            </CardTitle>
            <CardDescription>
              Tiket yang Anda cari tidak tersedia atau ID tiket tidak valid.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/tickets">
                <ArrowLeft className="size-4" />
                Kembali ke Antrean Tiket
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const {
    ticket,
    reporter,
    assignedTo,
    conversationMessages,
    triageSnapshots,
    ticketCorrections,
    staffOptions,
  } = detail

  return (
    <div className="space-y-6">
      {/* Header Atas Detail Tiket */}
      <div className="space-y-3">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2 text-slate-600">
            <Link to="/tickets">
              <ArrowLeft className="size-4" />
              Kembali ke Antrean Tiket
            </Link>
          </Button>
        </div>

        <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900">
                {ticket.ticketCode}
              </h1>
              <PriorityBadge priority={ticket.prioritas} />
              <StatusBadge status={ticket.status} />
              <TriageModeBadge mode={ticket.triageMode} />
              {ticket.isCorrected ? (
                <Badge
                  variant="outline"
                  className="border-indigo-300 bg-indigo-50 text-indigo-800"
                >
                  Dikoreksi Petugas
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-slate-500">
              Masuk: {formatDateTimeId(ticket.createdAt)} · Diperbarui:{' '}
              {formatDateTimeId(ticket.updatedAt)}
              {assignedTo ? ` · Petugas: ${assignedTo.name}` : ' · Belum ditugaskan'}
            </p>
          </div>
        </div>
      </div>

      {/* Peringatan Khusus Fallback Manual yang Belum Dilengkapi */}
      {ticket.triageMode === 'manual_fallback' && !ticket.isCorrected ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Tiket ini masuk melalui jalur Fallback Manual
            </p>
            <p className="mt-0.5 text-amber-900">
              Layanan triase LLM mengalami gangguan saat pelaporan sehingga
              prioritas sementara ditetapkan ke P3. Silakan lengkapi Kategori,
              Dampak, dan Urgensi melalui Formulir Koreksi Triase di sebelah
              kanan.
            </p>
          </div>
        </div>
      ) : null}

      {/* Tata Letak 2 Kolom */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Kolom Kiri (Konten Utama) */}
        <div className="space-y-6 lg:col-span-2">
          <ProblemSummaryCard ticket={ticket} />

          <SnapshotComparisonSection snapshots={triageSnapshots} />

          <ConversationTranscriptCard
            messages={conversationMessages}
            fallbackTranscript={ticket.transkripLengkap}
          />

          <CorrectionAuditCard corrections={ticketCorrections} />
        </div>

        {/* Kolom Kanan (Info Pelapor & Formulir Aksi Petugas) */}
        <div className="space-y-6">
          <Card className="gap-4 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserIcon className="size-4 text-slate-600" />
                Informasi Pelapor
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 px-5 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Nama Lengkap
                </p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  {reporter.fullName}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Lokasi / Unit Kerja
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-slate-800">
                  <MapPin className="size-3.5 shrink-0 text-slate-400" />
                  <span>{reporter.locationUnit}</span>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t pt-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Username Telegram
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-800">
                    {reporter.telegramUsername
                      ? `@${reporter.telegramUsername}`
                      : 'Tidak diatur'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Jumlah Klarifikasi
                  </p>
                  <p className="mt-0.5 font-medium text-slate-800">
                    {ticket.jumlahKlarifikasi} putaran
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <StatusUpdateFormCard
            ticket={ticket}
            assignedTo={assignedTo}
            staffOptions={staffOptions}
          />

          <TriageCorrectionFormCard ticket={ticket} />
        </div>
      </div>
    </div>
  )
}

function ProblemSummaryCard({ ticket }: { ticket: TicketDetailRecord }) {
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle className="text-base">
          Ringkasan Masalah &amp; Hasil Triase Aktif
        </CardTitle>
        <CardDescription>
          Klasifikasi aktif yang digunakan pada antrean operasional helpdesk.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-5 text-sm">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-slate-50 p-3">
          <CategoryBadge category={ticket.kategori} />
          <LevelBadge level={ticket.dampak} prefix="Dampak" />
          <LevelBadge level={ticket.urgensi} prefix="Urgensi" />
          <PriorityBadge priority={ticket.prioritas} />
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Ringkasan Masalah
          </p>
          <p className="leading-relaxed text-slate-900">
            {ticket.ringkasanMasalah}
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Alasan Triase LLM
          </p>
          <p className="leading-relaxed text-slate-700">
            {ticket.alasanTriase
              ? ticket.alasanTriase
              : 'Tidak tersedia alasan otomatis (tiket dibuat melalui fallback manual).'}
          </p>
        </div>

        <div className="space-y-1 rounded-md border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Pesan Awal Pelapor
          </p>
          <p className="whitespace-pre-wrap text-slate-800">
            {ticket.pesanAwal}
          </p>
        </div>

        {ticket.catatanPenyelesaian ? (
          <div className="space-y-1 rounded-md border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
              Catatan Penyelesaian / Tindak Lanjut IT
            </p>
            <p className="whitespace-pre-wrap text-emerald-950">
              {ticket.catatanPenyelesaian}
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-xs sm:grid-cols-4">
          <div>
            <p className="text-slate-500">Dibuat</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {formatDateTimeId(ticket.createdAt)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Mulai Diproses</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {formatDateTimeId(ticket.inProgressAt)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Selesai</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {formatDateTimeId(ticket.resolvedAt)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Dibatalkan</p>
            <p className="mt-0.5 font-medium text-slate-800">
              {formatDateTimeId(ticket.cancelledAt)}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function SnapshotCard({
  title,
  snapshot,
  highlightBorder,
}: {
  title: string
  snapshot: TicketSnapshotItem
  highlightBorder?: boolean
}) {
  return (
    <div
      className={`space-y-3 rounded-lg border p-4 ${
        highlightBorder
          ? 'border-blue-200 bg-blue-50/30'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <PriorityBadge priority={snapshot.prioritas} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <CategoryBadge category={snapshot.kategori} />
        <LevelBadge level={snapshot.dampak} prefix="Dampak" />
        <LevelBadge level={snapshot.urgensi} prefix="Urgensi" />
      </div>

      <div className="space-y-1 text-xs">
        <p className="font-medium text-slate-600">Alasan Singkat:</p>
        <p className="leading-relaxed text-slate-700">
          {snapshot.alasanSingkat}
        </p>
      </div>

      {snapshot.pertanyaanKlarifikasi ? (
        <div className="rounded border border-slate-200 bg-slate-50 p-2 text-xs">
          <p className="font-medium text-slate-600">Pertanyaan Klarifikasi:</p>
          <p className="mt-0.5 text-slate-800">
            {snapshot.pertanyaanKlarifikasi}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs text-slate-500">
        <span className="font-mono">{snapshot.modelName}</span>
        <span>
          Latensi:{' '}
          {snapshot.latencyMs !== null ? `${snapshot.latencyMs} ms` : '-'}
        </span>
      </div>
    </div>
  )
}

function SnapshotComparisonSection({
  snapshots,
}: {
  snapshots: TicketSnapshotItem[]
}) {
  const firstSnapshot = snapshots.find((item) => item.stage === 'first_message')
  const postSnapshots = snapshots.filter(
    (item) => item.stage === 'post_clarification',
  )
  const latestPostSnapshot =
    postSnapshots.length > 0 ? postSnapshots[postSnapshots.length - 1] : undefined
  const intermediatePostSnapshots =
    postSnapshots.length > 1 ? postSnapshots.slice(0, -1) : []

  const priorityChanged =
    firstSnapshot &&
    latestPostSnapshot &&
    firstSnapshot.prioritas !== latestPostSnapshot.prioritas

  const categoryChanged =
    firstSnapshot &&
    latestPostSnapshot &&
    firstSnapshot.kategori !== latestPostSnapshot.kategori

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <GitCompare className="size-4 text-slate-600" />
              Perbandingan Snapshot Triase LLM
            </CardTitle>
            <CardDescription>
              Rekaman klasifikasi pada pesan pertama dibanding hasil setelah
              klarifikasi pelapor.
            </CardDescription>
          </div>
          {priorityChanged || categoryChanged ? (
            <Badge
              variant="outline"
              className="border-blue-300 bg-blue-50 text-blue-800"
            >
              Berubah Pascaklarifikasi
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-5">
        {snapshots.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Tidak ada snapshot triase LLM untuk tiket ini (tiket dibuat melalui
            fallback manual).
          </p>
        ) : firstSnapshot && latestPostSnapshot ? (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <SnapshotCard
                title="Pesan Pertama (Putaran 0)"
                snapshot={firstSnapshot}
              />
              <SnapshotCard
                title={`Pascaklarifikasi (Putaran ${latestPostSnapshot.roundNumber})`}
                snapshot={latestPostSnapshot}
                highlightBorder
              />
            </div>

            {intermediatePostSnapshots.length > 0 ? (
              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Snapshot Klarifikasi Antara
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  {intermediatePostSnapshots.map((snap) => (
                    <SnapshotCard
                      key={snap.id}
                      title={`Pascaklarifikasi (Putaran ${snap.roundNumber})`}
                      snapshot={snap}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="space-y-3">
            {snapshots.map((snap) => (
              <SnapshotCard
                key={snap.id}
                title={
                  snap.stage === 'first_message'
                    ? 'Pesan Pertama (Putaran 0)'
                    : `Pascaklarifikasi (Putaran ${snap.roundNumber})`
                }
                snapshot={snap}
              />
            ))}
            <p className="text-xs text-slate-500">
              Triase selesai langsung pada pesan pertama tanpa memerlukan
              putaran klarifikasi tambahan.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ConversationTranscriptCard({
  messages,
  fallbackTranscript,
}: {
  messages: TriageMessageTurn[]
  fallbackTranscript: string
}) {
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquare className="size-4 text-slate-600" />
          Riwayat Percakapan Telegram
        </CardTitle>
        <CardDescription>
          Transkrip lengkap interaksi pelapor dengan bot selama proses triase
          dan klarifikasi.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {messages.length > 0 ? (
          <div className="space-y-3 rounded-lg border bg-slate-50 p-4">
            {messages.map((turn, index) => {
              const isUser = turn.role === 'user'
              return (
                <div
                  key={`${turn.timestamp}-${index}`}
                  className={`flex flex-col ${
                    isUser ? 'items-start' : 'items-end'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm shadow-2xs ${
                      isUser
                        ? 'rounded-tl-xs border border-slate-200 bg-white text-slate-900'
                        : 'rounded-tr-xs border border-sky-200 bg-sky-50 text-slate-900'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      {isUser ? (
                        <>
                          <UserIcon className="size-3" />
                          <span>Pelapor</span>
                        </>
                      ) : (
                        <>
                          <Bot className="size-3 text-sky-700" />
                          <span className="text-sky-800">Bot Helpdesk</span>
                        </>
                      )}
                      <span className="font-normal text-slate-400">
                        · {formatDateTimeId(turn.timestamp)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {turn.text}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <pre className="overflow-x-auto rounded-lg border bg-slate-50 p-4 font-sans text-sm whitespace-pre-wrap text-slate-800">
            {fallbackTranscript || 'Transkrip percakapan tidak tersedia.'}
          </pre>
        )}
      </CardContent>
    </Card>
  )
}

function CorrectionAuditCard({
  corrections,
}: {
  corrections: TicketCorrectionAuditItem[]
}) {
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="size-4 text-slate-600" />
          Riwayat Audit Koreksi Petugas
        </CardTitle>
        <CardDescription>
          Catatan permanen setiap perubahan klasifikasi triase dan hitung ulang
          prioritas ITIL 4.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        {corrections.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada koreksi triase yang dilakukan oleh petugas IT.
          </p>
        ) : (
          <div className="space-y-3">
            {corrections.map((item) => (
              <div
                key={item.id}
                className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-4 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {item.correctedBy.name}
                  </p>
                  <span className="text-xs text-slate-500">
                    {formatDateTimeId(item.createdAt)}
                  </span>
                </div>

                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-500">Kategori:</span>
                    <CategoryBadge category={item.oldKategori} />
                    <ArrowRight className="size-3 text-slate-400" />
                    <CategoryBadge category={item.newKategori} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-500">
                      Prioritas:
                    </span>
                    <PriorityBadge priority={item.oldPrioritas} />
                    <ArrowRight className="size-3 text-slate-400" />
                    <PriorityBadge priority={item.newPrioritas} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-500">Dampak:</span>
                    <LevelBadge level={item.oldDampak} />
                    <ArrowRight className="size-3 text-slate-400" />
                    <LevelBadge level={item.newDampak} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-500">Urgensi:</span>
                    <LevelBadge level={item.oldUrgensi} />
                    <ArrowRight className="size-3 text-slate-400" />
                    <LevelBadge level={item.newUrgensi} />
                  </div>
                </div>

                <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-600">
                    Catatan Koreksi:{' '}
                  </span>
                  {item.catatanKoreksi}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function StatusUpdateFormCard({
  ticket,
  assignedTo,
  staffOptions,
}: {
  ticket: TicketDetailRecord
  assignedTo: TicketStaffSummary | null
  staffOptions: TicketStaffSummary[]
}) {
  const router = useRouter()
  const [status, setStatus] = useState<TicketStatus>(ticket.status)
  const [assignedToId, setAssignedToId] = useState<string>(
    assignedTo?.id ?? '',
  )
  const [catatanPenyelesaian, setCatatanPenyelesaian] = useState<string>(
    ticket.catatanPenyelesaian ?? '',
  )
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error'
    message: string
  } | null>(null)

  const currentAssigneeId = assignedTo?.id ?? ''
  const isCurrentAssigneeInActiveList =
    !assignedTo || staffOptions.some((staff) => staff.id === assignedTo.id)

  useEffect(() => {
    setStatus(ticket.status)
    setAssignedToId(assignedTo?.id ?? '')
    setCatatanPenyelesaian(ticket.catatanPenyelesaian ?? '')
  }, [ticket.id, ticket.status, ticket.catatanPenyelesaian, assignedTo?.id])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)
    setSubmitting(true)

    try {
      // Hindari mengirim ulang ID petugas lama yang sudah nonaktif apabila petugas tidak diubah
      const assigneeChanged = assignedToId !== currentAssigneeId
      const payloadAssignedToId = assigneeChanged
        ? assignedToId.length > 0
          ? assignedToId
          : null
        : undefined

      const result = await updateTicketStatusFn({
        data: {
          ticketId: ticket.id,
          status,
          assignedToId: payloadAssignedToId,
          catatanPenyelesaian: catatanPenyelesaian.trim() || null,
        },
      })

      await router.invalidate()

      let successMessage = 'Status dan penugasan tiket berhasil diperbarui.'
      if (result.statusChanged) {
        if (result.notification?.sent) {
          successMessage =
            'Status tiket diperbarui dan notifikasi Telegram berhasil dikirim ke pelapor.'
        } else if (result.notification?.reason === 'bot_token_unset') {
          successMessage =
            'Status tiket berhasil diperbarui (notifikasi Telegram dilewati karena token bot belum diatur).'
        } else {
          successMessage =
            'Status tiket berhasil diperbarui, tetapi pengiriman notifikasi Telegram gagal.'
        }
      }

      setFeedback({ kind: 'success', message: successMessage })
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(
          error,
          'Gagal memperbarui status tiket. Periksa kembali isian formulir.',
        ),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <SlidersHorizontal className="size-4 text-slate-600" />
          Pembaruan Status &amp; Penugasan
        </CardTitle>
        <CardDescription>
          Perubahan status otomatis mengirimkan notifikasi ke Telegram pelapor.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ticket-status">Status Tiket</Label>
            <Select
              id="ticket-status"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as TicketStatus)
              }
            >
              {TICKET_STATUSES.map((option) => {
                const allowed = canTransitionTicketStatus(ticket.status, option)
                return (
                  <option key={option} value={option} disabled={!allowed}>
                    {TICKET_STATUS_LABELS[option]}
                    {!allowed ? ' (Transisi tidak valid)' : ''}
                  </option>
                )
              })}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ticket-assignee">Petugas IT Ditugaskan</Label>
            <Select
              id="ticket-assignee"
              value={assignedToId}
              onChange={(event) => setAssignedToId(event.target.value)}
            >
              <option value="">Belum ditugaskan</option>
              {!isCurrentAssigneeInActiveList && assignedTo ? (
                <option value={assignedTo.id}>
                  {assignedTo.name} (Nonaktif)
                </option>
              ) : null}
              {staffOptions.map((staff) => (
                <option key={staff.id} value={staff.id}>
                  {staff.name} ({USER_ROLE_LABELS[staff.role]})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ticket-resolution-note">
              Catatan Penyelesaian / Progres
            </Label>
            <Textarea
              id="ticket-resolution-note"
              rows={3}
              placeholder="Tuliskan tindakan penanganan atau catatan untuk pelapor..."
              value={catatanPenyelesaian}
              onChange={(event) => setCatatanPenyelesaian(event.target.value)}
            />
          </div>

          {feedback ? (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                feedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {feedback.kind === 'error' ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            <Send className="size-4" />
            {submitting ? 'Menyimpan...' : 'Simpan Status'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function TriageCorrectionFormCard({
  ticket,
}: {
  ticket: TicketDetailRecord
}) {
  const router = useRouter()
  const [kategori, setKategori] = useState<TicketCategory | ''>(
    ticket.kategori ?? '',
  )
  const [dampak, setDampak] = useState<ImpactLevel | ''>(ticket.dampak ?? '')
  const [urgensi, setUrgensi] = useState<UrgencyLevel | ''>(
    ticket.urgensi ?? '',
  )
  const [catatanKoreksi, setCatatanKoreksi] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error'
    message: string
  } | null>(null)

  useEffect(() => {
    setKategori(ticket.kategori ?? '')
    setDampak(ticket.dampak ?? '')
    setUrgensi(ticket.urgensi ?? '')
  }, [ticket.id, ticket.kategori, ticket.dampak, ticket.urgensi])

  const previewPriority: PriorityLevel | null =
    dampak && urgensi ? computeItilPriority(dampak, urgensi) : null

  const priorityWillChange =
    previewPriority !== null && previewPriority !== ticket.prioritas

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)

    if (!kategori || !dampak || !urgensi) {
      setFeedback({
        kind: 'error',
        message: 'Pilih Kategori, Dampak, dan Urgensi terlebih dahulu.',
      })
      return
    }

    const trimmedNote = catatanKoreksi.trim()
    if (trimmedNote.length === 0) {
      setFeedback({
        kind: 'error',
        message: 'Catatan koreksi wajib diisi sebagai jejak audit.',
      })
      return
    }

    setSubmitting(true)
    try {
      const result = await correctTicketTriageFn({
        data: {
          ticketId: ticket.id,
          kategori,
          dampak,
          urgensi,
          catatanKoreksi: trimmedNote,
        },
      })

      setCatatanKoreksi('')
      await router.invalidate()
      setFeedback({
        kind: 'success',
        message: `Koreksi triase disimpan. Prioritas dihitung ulang menjadi ${result.ticket.prioritas} dan tercatat pada audit.`,
      })
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: getErrorMessage(
          error,
          'Gagal menyimpan koreksi triase tiket.',
        ),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardEdit className="size-4 text-slate-600" />
          Koreksi Triase &amp; Hitung Ulang ITIL 4
        </CardTitle>
        <CardDescription>
          Prioritas dihitung otomatis dari matriks Dampak × Urgensi ITIL 4 dan
          disimpan ke riwayat audit koreksi.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="correct-kategori">Kategori Layanan</Label>
            <Select
              id="correct-kategori"
              required
              value={kategori}
              onChange={(event) =>
                setKategori(event.target.value as TicketCategory | '')
              }
            >
              <option value="" disabled>
                Pilih kategori...
              </option>
              {TICKET_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {CATEGORY_LABELS[item]}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="correct-dampak">Dampak</Label>
              <Select
                id="correct-dampak"
                required
                value={dampak}
                onChange={(event) =>
                  setDampak(event.target.value as ImpactLevel | '')
                }
              >
                <option value="" disabled>
                  Pilih dampak...
                </option>
                {IMPACT_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="correct-urgensi">Urgensi</Label>
              <Select
                id="correct-urgensi"
                required
                value={urgensi}
                onChange={(event) =>
                  setUrgensi(event.target.value as UrgencyLevel | '')
                }
              >
                <option value="" disabled>
                  Pilih urgensi...
                </option>
                {URGENCY_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Pratinjau Langsung Prioritas ITIL 4 */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-600">
              Pratinjau Prioritas (Matriks ITIL 4)
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {previewPriority ? (
                <>
                  {priorityWillChange ? (
                    <>
                      <PriorityBadge priority={ticket.prioritas} />
                      <ArrowRight className="size-3.5 text-slate-400" />
                    </>
                  ) : null}
                  <PriorityBadge priority={previewPriority} />
                </>
              ) : (
                <span className="text-xs text-slate-500">
                  Pilih Dampak dan Urgensi untuk melihat hasil prioritas.
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="correct-note">
              Catatan Koreksi <span className="text-red-600">*</span>
            </Label>
            <Textarea
              id="correct-note"
              rows={3}
              required
              placeholder="Jelaskan alasan koreksi kategori, dampak, atau urgensi..."
              value={catatanKoreksi}
              onChange={(event) => setCatatanKoreksi(event.target.value)}
            />
          </div>

          {feedback ? (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
                feedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {feedback.kind === 'error' ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            variant="default"
            className="w-full"
            disabled={
              submitting ||
              !kategori ||
              !dampak ||
              !urgensi ||
              catatanKoreksi.trim().length === 0
            }
          >
            <ClipboardEdit className="size-4" />
            {submitting ? 'Menyimpan...' : 'Simpan Koreksi'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
