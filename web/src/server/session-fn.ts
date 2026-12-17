import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'

import {
  getSessionUser,
  type AuthenticatedUser,
} from '#/server/auth-guard'

export const getCurrentSessionFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<AuthenticatedUser | null> => {
    const headers = getRequestHeaders()
    return getSessionUser(headers)
  },
)
