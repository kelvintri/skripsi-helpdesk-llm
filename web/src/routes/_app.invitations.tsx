import { createFileRoute, useRouter } from '@tanstack/react-router'
import {
  Bot,
  Check,
  Copy,
  Link2,
  Plus,
  UserCheck,
  Users,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'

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
import type { InvitationMode, ReporterOnboardingState } from '@/domain/ticket'
import type {
  CreatedInvitationResult,
  InvitationListItem,
} from '#/server/invitations/invitation-admin-service'
import {
  createInvitationFn,
  listInvitationsAndReportersFn,
  toggleInvitationActiveFn,
  toggleReporterActiveFn,
} from '#/server/invitations/invitation-fn'

const INVITATION_MODE_LABELS: Record<InvitationMode, string> = {
  single_user: 'Sekali Pakai (Per Karyawan)',
  location_shared: 'Pakai Ulang (Per Lokasi / Site)',
}

const ONBOARDING_STATE_LABELS: Record<ReporterOnboardingState, string> = {
  active: 'Aktif',
  awaiting_name: 'Menunggu Nama',
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeZone: 'Asia/Makassar',
})

function formatDateId(isoString: string | null): string {
  if (!isoString) return 'Tanpa batas'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return dateFormatter.format(date)
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }
  return fallback
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Jatuh ke mekanisme fallback ketika konteks non-HTTPS membatasi Clipboard API
    }
  }
  if (typeof document === 'undefined') {
    return false
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  document.body.removeChild(textarea)
  return copied
}

function getInvitationStatusBadge(item: InvitationListItem) {
  const isExpired =
    item.expiresAt !== null && new Date(item.expiresAt).getTime() <= Date.now()
  const isExhausted = item.maxUses !== null && item.usedCount >= item.maxUses

  if (!item.isActive) {
    return (
      <Badge
        variant="outline"
        className="border-slate-300 bg-slate-100 text-slate-700"
      >
        Nonaktif
      </Badge>
    )
  }
  if (isExpired) {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 bg-amber-50 text-amber-900"
      >
        Kedaluwarsa
      </Badge>
    )
  }
  if (isExhausted) {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 bg-amber-50 text-amber-900"
      >
        Kuota Habis
      </Badge>
    )
  }
  return (
    <Badge
      variant="outline"
      className="border-emerald-300 bg-emerald-50 text-emerald-800"
    >
      Aktif
    </Badge>
  )
}

export const Route = createFileRoute('/_app/invitations')({
  loader: async () => {
    return listInvitationsAndReportersFn()
  },
  component: InvitationsPage,
})

function InvitationsPage() {
  const router = useRouter()
  const { invitations, telegramReporters, botUsername } = Route.useLoaderData()

  const [mode, setMode] = useState<InvitationMode>('single_user')
  const [locationUnit, setLocationUnit] = useState('')
  const [prefilledName, setPrefilledName] = useState('')
  const [maxUsesText, setMaxUsesText] = useState('')
  const [expiresInDaysText, setExpiresInDaysText] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [createdInvite, setCreatedInvite] =
    useState<CreatedInvitationResult | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null)
  const [busyReporterId, setBusyReporterId] = useState<string | null>(null)

  const activeInvitationCount = invitations.filter((item) => item.isActive).length
  const activeReporterCount = telegramReporters.filter(
    (rep) => rep.isActive,
  ).length

  async function handleCopyLink(key: string, text: string) {
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current))
      }, 2000)
    } else {
      setActionError(
        'Browser menolak akses papan klip otomatis. Silakan salin tautan secara manual.',
      )
    }
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    setActionError(null)

    const trimmedLocation = locationUnit.trim()
    if (!trimmedLocation) {
      setFormError('Lokasi / unit kerja wajib diisi.')
      return
    }

    let parsedMaxUses: number | null = null
    if (mode === 'location_shared' && maxUsesText.trim().length > 0) {
      const value = Number(maxUsesText.trim())
      if (!Number.isInteger(value) || value < 1) {
        setFormError('Maksimal penggunaan harus bilangan bulat minimal 1.')
        return
      }
      parsedMaxUses = value
    }

    let parsedExpiresInDays: number | null = null
    if (expiresInDaysText.trim().length > 0) {
      const value = Number(expiresInDaysText.trim())
      if (!Number.isInteger(value) || value < 1) {
        setFormError('Masa berlaku harus bilangan bulat minimal 1 hari.')
        return
      }
      parsedExpiresInDays = value
    }

    setSubmitting(true)
    try {
      const created = await createInvitationFn({
        data: {
          mode,
          locationUnit: trimmedLocation,
          prefilledName:
            mode === 'single_user' && prefilledName.trim().length > 0
              ? prefilledName.trim()
              : null,
          maxUses: mode === 'single_user' ? 1 : parsedMaxUses,
          expiresInDays: parsedExpiresInDays,
        },
      })

      setCreatedInvite(created)
      setLocationUnit('')
      setPrefilledName('')
      setMaxUsesText('')
      setExpiresInDaysText('')
      await router.invalidate()
    } catch (error) {
      setFormError(
        extractErrorMessage(error, 'Gagal membuat tautan undangan Telegram.'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleToggleInvitation(invitationId: string, nextActive: boolean) {
    setActionError(null)
    setBusyInvitationId(invitationId)
    try {
      await toggleInvitationActiveFn({
        data: { invitationId, isActive: nextActive },
      })
      await router.invalidate()
    } catch (error) {
      setActionError(
        extractErrorMessage(error, 'Gagal memperbarui status kode undangan.'),
      )
    } finally {
      setBusyInvitationId(null)
    }
  }

  async function handleToggleReporter(reporterId: string, nextActive: boolean) {
    setActionError(null)
    setBusyReporterId(reporterId)
    try {
      await toggleReporterActiveFn({
        data: { reporterId, isActive: nextActive },
      })
      await router.invalidate()
    } catch (error) {
      setActionError(
        extractErrorMessage(error, 'Gagal memperbarui status pelapor Telegram.'),
      )
    } finally {
      setBusyReporterId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Undangan &amp; Pelapor Telegram
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola tautan aktivasi bot Telegram untuk karyawan Head Office dan
            Site Proyek PT XYZ.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="gap-1.5 bg-white px-3 py-1">
            <Link2 className="size-3.5 text-slate-500" />
            <span>{activeInvitationCount} undangan aktif</span>
          </Badge>
          <Badge variant="outline" className="gap-1.5 bg-white px-3 py-1">
            <UserCheck className="size-3.5 text-emerald-600" />
            <span>{activeReporterCount} pelapor aktif</span>
          </Badge>
        </div>
      </div>

      {!botUsername ? (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Variabel lingkungan <code className="font-mono">TELEGRAM_BOT_USERNAME</code>{' '}
          belum diatur. Tautan yang dihasilkan menggunakan format perintah{' '}
          <code className="font-mono">/start KODE</code>.
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Bot className="size-5 text-slate-700" />
            Buat Tautan Undangan Telegram
          </CardTitle>
          <CardDescription>
            Pilih mode sekali pakai untuk satu karyawan tertentu atau mode pakai
            ulang untuk dibagikan ke satu lokasi/site proyek.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="invite-mode">Mode Undangan</Label>
                <Select
                  id="invite-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as InvitationMode)}
                >
                  <option value="single_user">
                    Sekali Pakai (Per Karyawan)
                  </option>
                  <option value="location_shared">
                    Pakai Ulang (Per Lokasi / Site)
                  </option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invite-location">Lokasi / Unit Kerja</Label>
                <Input
                  id="invite-location"
                  required
                  placeholder="Contoh: Head Office — Finance atau Site Proyek Denpasar"
                  value={locationUnit}
                  onChange={(e) => setLocationUnit(e.target.value)}
                />
              </div>

              {mode === 'single_user' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="invite-prefilled-name">
                    Nama Karyawan (Opsional)
                  </Label>
                  <Input
                    id="invite-prefilled-name"
                    placeholder="Contoh: Raka Mahendra"
                    value={prefilledName}
                    onChange={(e) => setPrefilledName(e.target.value)}
                  />
                  <p className="text-xs text-slate-500">
                    Jika diisi, akun pelapor langsung aktif saat mengklik tautan.
                    Maksimal penggunaan otomatis 1 kali.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="invite-max-uses">
                    Maksimal Penggunaan (Opsional)
                  </Label>
                  <Input
                    id="invite-max-uses"
                    type="number"
                    min={1}
                    max={10000}
                    placeholder="Kosongkan untuk tanpa batas"
                    value={maxUsesText}
                    onChange={(e) => setMaxUsesText(e.target.value)}
                  />
                  <p className="text-xs text-slate-500">
                    Karyawan yang memakai tautan lokasi akan diminta mengisi nama
                    lengkap satu kali di bot Telegram.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="invite-expires-days">
                  Masa Berlaku (Hari, Opsional)
                </Label>
                <Input
                  id="invite-expires-days"
                  type="number"
                  min={1}
                  max={3650}
                  placeholder="Kosongkan jika tanpa batas waktu"
                  value={expiresInDaysText}
                  onChange={(e) => setExpiresInDaysText(e.target.value)}
                />
              </div>
            </div>

            {formError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {formError}
              </div>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" disabled={submitting}>
                <Plus className="size-4" />
                {submitting ? 'Membuat Undangan...' : 'Buat Undangan'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {createdInvite ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-emerald-950">
                Undangan berhasil dibuat ({createdInvite.invitation.code})
              </p>
              <p className="text-xs text-emerald-800">
                {INVITATION_MODE_LABELS[createdInvite.invitation.mode]} —{' '}
                {createdInvite.invitation.locationUnit}
                {createdInvite.invitation.prefilledName
                  ? ` (${createdInvite.invitation.prefilledName})`
                  : ''}
              </p>
              <div className="mt-2 rounded-md border border-emerald-200 bg-white px-3 py-2 font-mono text-xs break-all text-slate-900">
                {createdInvite.telegramDeepLink}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100"
              onClick={() =>
                handleCopyLink('latest-created', createdInvite.telegramDeepLink)
              }
            >
              {copiedKey === 'latest-created' ? (
                <>
                  <Check className="size-4" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  Salin Tautan
                </>
              )}
            </Button>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Daftar Kode Undangan</CardTitle>
          <CardDescription>
            Salin tautan untuk dibagikan kepada karyawan atau nonaktifkan kode
            yang tidak lagi digunakan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada kode undangan Telegram. Buat undangan baru melalui
              formulir di atas.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kode</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Lokasi / Unit</TableHead>
                  <TableHead>Pemakaian</TableHead>
                  <TableHead>Kedaluwarsa</TableHead>
                  <TableHead>Dibuat Oleh</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invitations.map((item) => {
                  const isBusy = busyInvitationId === item.id
                  const copyId = `invite-${item.id}`
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                        {item.code}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {item.mode === 'single_user'
                            ? 'Sekali Pakai'
                            : 'Pakai Ulang'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-slate-900">
                          {item.locationUnit}
                        </div>
                        {item.prefilledName ? (
                          <div className="text-xs text-slate-500">
                            Karyawan: {item.prefilledName}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-slate-700">
                        {item.usedCount} /{' '}
                        {item.maxUses === null ? 'Tanpa batas' : item.maxUses}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {formatDateId(item.expiresAt)}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {item.createdByName ?? '-'}
                      </TableCell>
                      <TableCell>{getInvitationStatusBadge(item)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              handleCopyLink(copyId, item.telegramDeepLink)
                            }
                          >
                            {copiedKey === copyId ? (
                              <>
                                <Check className="size-3" />
                                Tersalin
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" />
                                Salin Tautan
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant={item.isActive ? 'destructive' : 'outline'}
                            size="xs"
                            disabled={isBusy}
                            onClick={() =>
                              handleToggleInvitation(item.id, !item.isActive)
                            }
                          >
                            {isBusy
                              ? 'Menyimpan...'
                              : item.isActive
                                ? 'Nonaktifkan'
                                : 'Aktifkan'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="size-5 text-slate-700" />
            Daftar Pelapor Telegram Terdaftar
          </CardTitle>
          <CardDescription>
            Karyawan yang sudah mengaktifkan bot Telegram. Pelapor yang
            dinonaktifkan tidak dapat membuat tiket baru.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {telegramReporters.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada pelapor karyawan yang mengaktifkan bot Telegram.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama Lengkap</TableHead>
                  <TableHead>Lokasi / Unit</TableHead>
                  <TableHead>Username Telegram</TableHead>
                  <TableHead>Onboarding</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {telegramReporters.map((reporter) => {
                  const isBusy = busyReporterId === reporter.id
                  return (
                    <TableRow key={reporter.id}>
                      <TableCell className="font-medium text-slate-900">
                        {reporter.fullName}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {reporter.locationUnit}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-600">
                        {reporter.telegramUsername
                          ? `@${reporter.telegramUsername}`
                          : '-'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            reporter.onboardingState === 'active'
                              ? 'border-sky-200 bg-sky-50 text-sky-800'
                              : 'border-amber-300 bg-amber-50 text-amber-900'
                          }
                        >
                          {ONBOARDING_STATE_LABELS[reporter.onboardingState]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            reporter.isActive
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-red-300 bg-red-50 text-red-800'
                          }
                        >
                          {reporter.isActive ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant={reporter.isActive ? 'destructive' : 'outline'}
                          size="xs"
                          disabled={isBusy}
                          onClick={() =>
                            handleToggleReporter(reporter.id, !reporter.isActive)
                          }
                        >
                          {isBusy
                            ? 'Menyimpan...'
                            : reporter.isActive
                              ? 'Nonaktifkan'
                              : 'Aktifkan'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
