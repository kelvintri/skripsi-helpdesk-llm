import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { ShieldAlert, UserPlus, Users } from 'lucide-react'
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
import { USER_ROLE_LABELS, type UserRole } from '@/domain/ticket'
import type { WebUserListItem } from '#/server/users/user-admin-service'
import {
  createWebUserFn,
  listWebUsersFn,
  setWebUserActiveFn,
  updateWebUserFn,
} from '#/server/users/user-fn'

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeZone: 'Asia/Makassar',
})

function formatDateId(isoString: string): string {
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

interface UsersLoaderData {
  forbidden: boolean
  users: WebUserListItem[]
}

export const Route = createFileRoute('/_app/users')({
  loader: async ({ context }): Promise<UsersLoaderData> => {
    // BB-12: hindari mengambil data manajer di sisi rute sekaligus tetap dijaga oleh requireManagerUser di server
    if (context.currentUser.role !== 'manager_it') {
      return {
        forbidden: true,
        users: [],
      }
    }
    const users = await listWebUsersFn()
    return {
      forbidden: false,
      users,
    }
  },
  component: UsersPage,
})

function UsersPage() {
  const router = useRouter()
  const { currentUser } = Route.useRouteContext()
  const { forbidden, users } = Route.useLoaderData()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('it_support')

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyUserId, setBusyUserId] = useState<string | null>(null)

  if (forbidden || currentUser.role !== 'manager_it') {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card className="border-red-200 bg-white">
          <CardHeader>
            <div className="flex items-center gap-2 text-red-700">
              <ShieldAlert className="size-5 shrink-0" />
              <CardTitle className="text-xl text-red-900">
                Akses Ditolak (403)
              </CardTitle>
            </div>
            <CardDescription className="text-slate-700">
              Menu Manajemen Pengguna hanya dapat diakses oleh Kabag / Manager
              IT.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-sm text-slate-600">
              Akun Anda saat ini masuk sebagai{' '}
              <span className="font-semibold text-slate-900">
                {USER_ROLE_LABELS[currentUser.role]}
              </span>
              . Hubungi Kabag / Manager IT apabila memerlukan penambahan atau
              perubahan akun dasbor web.
            </p>
            <div>
              <Button asChild variant="outline">
                <Link to="/tickets">Kembali ke Antrean Tiket</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const activeManagerCount = users.filter(
    (item) => item.role === 'manager_it' && item.isActive,
  ).length

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    setFeedbackMsg(null)
    setActionError(null)

    if (name.trim().length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.')
      return
    }
    if (password.length < 8) {
      setFormError('Kata sandi minimal 8 karakter.')
      return
    }

    setSubmitting(true)
    try {
      const created = await createWebUserFn({
        data: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        },
      })
      setName('')
      setEmail('')
      setPassword('')
      setRole('it_support')
      setFeedbackMsg(
        `Akun ${created.name} (${created.email}) berhasil ditambahkan sebagai ${USER_ROLE_LABELS[created.role]}.`,
      )
      await router.invalidate()
    } catch (error) {
      setFormError(
        extractErrorMessage(error, 'Gagal menambahkan akun pengguna web.'),
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRoleChange(userId: string, nextRole: UserRole) {
    setActionError(null)
    setFeedbackMsg(null)
    setBusyUserId(userId)
    try {
      const updated = await updateWebUserFn({
        data: { userId, role: nextRole },
      })
      setFeedbackMsg(
        `Peran ${updated.name} berhasil diubah menjadi ${USER_ROLE_LABELS[updated.role]}.`,
      )
      await router.invalidate()
    } catch (error) {
      setActionError(
        extractErrorMessage(error, 'Gagal mengubah peran pengguna.'),
      )
    } finally {
      setBusyUserId(null)
    }
  }

  async function handleToggleActive(target: WebUserListItem) {
    setActionError(null)
    setFeedbackMsg(null)
    setBusyUserId(target.id)
    try {
      const nextActive = !target.isActive
      const result = await setWebUserActiveFn({
        data: { userId: target.id, isActive: nextActive },
      })
      if (!nextActive) {
        setFeedbackMsg(
          `Akun ${result.user.name} telah dinonaktifkan (${result.revokedSessionCount} sesi aktif dicabut).`,
        )
      } else {
        setFeedbackMsg(`Akun ${result.user.name} berhasil diaktifkan kembali.`)
      }
      await router.invalidate()
    } catch (error) {
      setActionError(
        extractErrorMessage(error, 'Gagal memperbarui status aktif pengguna.'),
      )
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Manajemen Pengguna Web
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola akun staf IT Support dan Kabag / Manager IT. Penonaktifan akun
          langsung mencabut seluruh sesi masuk aktif.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="size-5 text-slate-700" />
            Tambah Akun Pengguna Web
          </CardTitle>
          <CardDescription>
            Akun baru dapat langsung masuk ke dasbor menggunakan email dan kata
            sandi yang ditetapkan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="user-name">Nama Lengkap</Label>
                <Input
                  id="user-name"
                  required
                  minLength={2}
                  placeholder="Contoh: Staf IT Support 3"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-email">Email</Label>
                <Input
                  id="user-email"
                  type="email"
                  required
                  placeholder="nama@ptxyz.local"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-password">Kata Sandi</Label>
                <Input
                  id="user-password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Minimal 8 karakter"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-role">Peran</Label>
                <Select
                  id="user-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                >
                  <option value="it_support">IT Support</option>
                  <option value="manager_it">Kabag / Manager IT</option>
                </Select>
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
                <UserPlus className="size-4" />
                {submitting ? 'Menambahkan...' : 'Tambah Akun'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {feedbackMsg ? (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {feedbackMsg}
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
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="size-5 text-slate-700" />
            Daftar Akun Pengguna Web
          </CardTitle>
          <CardDescription>
            Ubah peran langsung dari daftar atau nonaktifkan akun untuk mencabut
            akses secara instan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {users.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada akun pengguna web yang terdaftar.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama &amp; Email</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead>Sesi Aktif</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((item) => {
                  const isSelf = item.id === currentUser.id
                  const isBusy = busyUserId === item.id
                  const isOnlyActiveManager =
                    item.role === 'manager_it' &&
                    item.isActive &&
                    activeManagerCount <= 1

                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">
                            {item.name}
                          </span>
                          {isSelf ? (
                            <Badge variant="secondary">Akun Anda</Badge>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.email}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-44">
                        <Select
                          aria-label={`Ubah peran ${item.name}`}
                          value={item.role}
                          disabled={isBusy || isOnlyActiveManager}
                          title={
                            isOnlyActiveManager
                              ? 'Tidak dapat menurunkan peran Kabag / Manager IT terakhir yang aktif.'
                              : undefined
                          }
                          onChange={(e) =>
                            handleRoleChange(
                              item.id,
                              e.target.value as UserRole,
                            )
                          }
                        >
                          <option value="it_support">IT Support</option>
                          <option value="manager_it">Kabag / Manager IT</option>
                        </Select>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-slate-700">
                        {item.activeSessionCount} sesi
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            item.isActive
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-red-300 bg-red-50 text-red-800'
                          }
                        >
                          {item.isActive ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {formatDateId(item.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end gap-1">
                          <Button
                            type="button"
                            variant={item.isActive ? 'destructive' : 'outline'}
                            size="xs"
                            disabled={isBusy || isSelf}
                            title={
                              isSelf
                                ? 'Anda tidak dapat menonaktifkan akun Anda sendiri.'
                                : undefined
                            }
                            onClick={() => handleToggleActive(item)}
                          >
                            {isBusy
                              ? 'Menyimpan...'
                              : item.isActive
                                ? 'Nonaktifkan'
                                : 'Aktifkan'}
                          </Button>
                          {isSelf ? (
                            <span className="text-[11px] text-slate-500">
                              Akun sedang digunakan
                            </span>
                          ) : null}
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
    </div>
  )
}
