import { createServerFn } from '@tanstack/react-start'
import {
  getRequestHeaders,
  setResponseStatus,
} from '@tanstack/react-start/server'

import { db } from '#/db'
import { HttpAuthError, requireManagerUser } from '#/server/auth-guard'
import {
  UserAdminError,
  createWebUser,
  listWebUsers,
  setWebUserActive,
  updateWebUser,
  type CreateWebUserInput,
  type SetWebUserActivePayload,
  type SetWebUserActiveResult,
  type UpdateWebUserPayload,
  type WebUserListItem,
} from '#/server/users/user-admin-service'

function rethrowWithHttpStatus(error: unknown): never {
  if (error instanceof HttpAuthError) {
    setResponseStatus(error.status)
    throw error
  }
  if (error instanceof UserAdminError) {
    setResponseStatus(error.status)
    throw new Error(error.message)
  }
  throw error
}

export const listWebUsersFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<WebUserListItem[]> => {
    try {
      await requireManagerUser(getRequestHeaders())
      return await listWebUsers(db)
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  },
)

export const createWebUserFn = createServerFn({ method: 'POST' })
  .validator((input: CreateWebUserInput) => input)
  .handler(async ({ data }): Promise<WebUserListItem> => {
    try {
      await requireManagerUser(getRequestHeaders())
      return await createWebUser(db, data)
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  })

export const updateWebUserFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateWebUserPayload) => input)
  .handler(async ({ data }): Promise<WebUserListItem> => {
    try {
      const manager = await requireManagerUser(getRequestHeaders())
      return await updateWebUser(db, {
        ...data,
        actorUserId: manager.id,
      })
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  })

export const setWebUserActiveFn = createServerFn({ method: 'POST' })
  .validator((input: SetWebUserActivePayload) => input)
  .handler(async ({ data }): Promise<SetWebUserActiveResult> => {
    try {
      const manager = await requireManagerUser(getRequestHeaders())
      return await setWebUserActive(db, {
        ...data,
        actorUserId: manager.id,
      })
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  })
