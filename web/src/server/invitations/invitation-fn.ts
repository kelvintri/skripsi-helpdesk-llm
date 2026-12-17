import { createServerFn } from '@tanstack/react-start'
import {
  getRequestHeaders,
  setResponseStatus,
} from '@tanstack/react-start/server'

import { db } from '#/db'
import { HttpAuthError, requireAuthenticatedUser } from '#/server/auth-guard'
import {
  InvitationServiceError,
  createInvitation,
  listInvitationsAndReporters,
  toggleInvitationActive,
  toggleReporterActive,
  type CreateInvitationInput,
  type CreatedInvitationResult,
  type InvitationsAndReportersResult,
  type ToggleInvitationActiveInput,
  type ToggleReporterActiveInput,
} from '#/server/invitations/invitation-admin-service'

function rethrowWithHttpStatus(error: unknown): never {
  if (error instanceof HttpAuthError) {
    setResponseStatus(error.status)
    throw error
  }
  if (error instanceof InvitationServiceError) {
    setResponseStatus(error.status)
    throw new Error(error.message)
  }
  throw error
}

export const listInvitationsAndReportersFn = createServerFn({
  method: 'GET',
}).handler(async (): Promise<InvitationsAndReportersResult> => {
  try {
    await requireAuthenticatedUser(getRequestHeaders())
    return await listInvitationsAndReporters(db)
  } catch (error) {
    rethrowWithHttpStatus(error)
  }
})

export const createInvitationFn = createServerFn({ method: 'POST' })
  .validator((input: CreateInvitationInput) => input)
  .handler(async ({ data }): Promise<CreatedInvitationResult> => {
    try {
      const currentUser = await requireAuthenticatedUser(getRequestHeaders())
      return await createInvitation(db, data, {
        createdById: currentUser.id,
        createdByName: currentUser.name,
      })
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  })

export const toggleInvitationActiveFn = createServerFn({ method: 'POST' })
  .validator((input: ToggleInvitationActiveInput) => input)
  .handler(async ({ data }) => {
    try {
      await requireAuthenticatedUser(getRequestHeaders())
      return await toggleInvitationActive(db, data.invitationId, data.isActive)
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  })

export const toggleReporterActiveFn = createServerFn({ method: 'POST' })
  .validator((input: ToggleReporterActiveInput) => input)
  .handler(async ({ data }) => {
    try {
      await requireAuthenticatedUser(getRequestHeaders())
      return await toggleReporterActive(db, data.reporterId, data.isActive)
    } catch (error) {
      rethrowWithHttpStatus(error)
    }
  })
