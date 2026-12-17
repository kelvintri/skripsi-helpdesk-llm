import { createFileRoute, redirect } from '@tanstack/react-router'

import { getCurrentSessionFn } from '#/server/session-fn'

export const Route = createFileRoute('/')({
  beforeLoad: async () => {
    const currentUser = await getCurrentSessionFn()
    if (currentUser) {
      throw redirect({ to: '/tickets' })
    }
    throw redirect({ to: '/login' })
  },
  component: () => null,
})
