import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'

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
import { authClient } from '@/lib/auth-client'
import { getCurrentSessionFn } from '#/server/session-fn'

export const Route = createFileRoute('/login')({
  beforeLoad: async () => {
    const currentUser = await getCurrentSessionFn()
    if (currentUser) {
      throw redirect({ to: '/tickets' })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMsg(null)
    setSubmitting(true)

    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
      })

      if (result.error) {
        setErrorMsg(
          result.error.message ||
            'Email atau kata sandi tidak valid, atau akun telah dinonaktifkan.',
        )
        return
      }

      await router.invalidate()
      await router.navigate({ to: '/tickets' })
    } catch {
      setErrorMsg('Gagal menghubungi server autentikasi. Coba beberapa saat lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2 text-slate-700">
            <ShieldCheck className="size-5" />
            <span className="text-xs font-semibold tracking-wider uppercase">
              PT XYZ — Layanan IT Support
            </span>
          </div>
          <CardTitle className="text-2xl font-bold">
            Masuk Dasbor Helpdesk
          </CardTitle>
          <CardDescription>
            Khusus staf IT Support dan Kabag / Manager IT. Karyawan melaporkan
            gangguan langsung melalui Telegram Bot.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="nama@ptxyz.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Kata Sandi</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {errorMsg ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                {errorMsg}
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Memproses...' : 'Masuk'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
