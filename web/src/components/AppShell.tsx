import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import {
  BarChart3,
  Bot,
  LogOut,
  Menu,
  Ticket,
  Users,
  X,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { USER_ROLE_LABELS } from '@/domain/ticket'
import { authClient } from '@/lib/auth-client'
import type { AuthenticatedUser } from '#/server/auth-guard'

interface NavItem {
  to: '/tickets' | '/invitations' | '/reports' | '/users'
  label: string
  icon: typeof Ticket
  managerOnly?: boolean
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: '/tickets', label: 'Antrean Tiket', icon: Ticket },
  { to: '/invitations', label: 'Undangan Telegram', icon: Bot },
  { to: '/reports', label: 'Laporan Layanan', icon: BarChart3, managerOnly: true },
  { to: '/users', label: 'Manajemen Pengguna', icon: Users, managerOnly: true },
]

export function AppShell({
  user,
  children,
}: {
  user: AuthenticatedUser
  children: ReactNode
}) {
  const router = useRouter()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.managerOnly || user.role === 'manager_it',
  )

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await authClient.signOut()
      await router.navigate({ to: '/login' })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="hidden w-60 shrink-0 flex-col border-r bg-white md:sticky md:top-0 md:flex md:h-screen">
        <div className="border-b px-5 py-4">
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            PT XYZ — IT Support
          </p>
          <h1 className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
            Helpdesk TI LLM
          </h1>
        </div>

        <nav className="flex flex-1 flex-col gap-1 p-3" aria-label="Navigasi utama">
          {visibleNav.map((item) => {
            const Icon = item.icon
            const isActive =
              pathname === item.to || pathname.startsWith(`${item.to}/`)
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="border-t p-4">
          <div className="mb-3 space-y-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user.name}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <Badge variant="secondary" className="mt-1">
              {USER_ROLE_LABELS[user.role]}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            disabled={signingOut}
            onClick={handleSignOut}
          >
            <LogOut className="size-4" />
            {signingOut ? 'Keluar...' : 'Keluar'}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b bg-white px-4 py-3 md:hidden">
          <div>
            <p className="text-xs font-medium text-slate-500">PT XYZ</p>
            <p className="text-sm font-bold text-slate-900">Helpdesk TI LLM</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Buka menu navigasi"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </Button>
        </header>

        {mobileOpen ? (
          <div className="border-b bg-white px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1">
              {visibleNav.map((item) => {
                const Icon = item.icon
                const isActive =
                  pathname === item.to || pathname.startsWith(`${item.to}/`)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="size-4" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </nav>
            <div className="mt-3 flex items-center justify-between border-t pt-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="text-xs text-slate-500">
                  {USER_ROLE_LABELS[user.role]}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={signingOut}
                onClick={handleSignOut}
              >
                Keluar
              </Button>
            </div>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}
