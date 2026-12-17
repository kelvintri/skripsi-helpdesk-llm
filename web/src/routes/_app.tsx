import { Outlet, createFileRoute, redirect } from '@tanstack/react-router'

import { AppShell } from '@/components/AppShell'
import { getCurrentSessionFn } from '#/server/session-fn'

export const Route = createFileRoute('/_app')({
  beforeLoad: async () => {
    const currentUser = await getCurrentSessionFn()
    if (!currentUser) {
      throw redirect({ to: '/login' })
    }
    return { currentUser }
  },
  component: AppLayout,
})

function AppLayout() {
  const { currentUser } = Route.useRouteContext()
  return (
    <AppShell user={currentUser}>
      <Outlet />
    </AppShell>
  )
}
