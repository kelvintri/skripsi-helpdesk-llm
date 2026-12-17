import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { z } from 'zod'

import { db } from '#/db'
import { logger } from '#/lib/logger'
import { requireAuthenticatedUser } from '#/server/auth-guard'
import {
  notifyReporterStatusChange,
  type NotifyReporterStatusChangeResult,
} from '#/server/telegram/telegram-api'
import {
  correctTicketTriage,
  correctTicketTriageSchema,
  getTicketDetail,
  listTickets,
  ticketListFilterSchema,
  updateTicketStatus,
  updateTicketStatusSchema,
  type CorrectTicketTriageResult,
  type ListTicketsResult,
  type TicketDetailResult,
  type TicketListFilters,
  type TicketRecord,
} from '#/server/tickets/ticket-service'
import type { TicketStatus } from '#/domain/ticket'

const getTicketDetailInputSchema = z.object({
  ticketId: z.string().trim().min(1, 'ID tiket wajib diisi.'),
})

const correctTicketTriageFnInputSchema = correctTicketTriageSchema.omit({
  actorUserId: true,
})

const updateTicketStatusFnInputSchema = updateTicketStatusSchema.omit({
  actorUserId: true,
})

export type CorrectTicketTriageFnInput = z.infer<
  typeof correctTicketTriageFnInputSchema
>

export type UpdateTicketStatusFnInput = z.infer<
  typeof updateTicketStatusFnInputSchema
>

export interface UpdateTicketStatusFnResult {
  ticket: TicketRecord
  oldStatus: TicketStatus
  newStatus: TicketStatus
  statusChanged: boolean
  notification: NotifyReporterStatusChangeResult | null
}

export const listTicketsFn = createServerFn({ method: 'GET' })
  .validator((input?: TicketListFilters): TicketListFilters =>
    ticketListFilterSchema.parse(input ?? {}),
  )
  .handler(async ({ data }): Promise<ListTicketsResult> => {
    await requireAuthenticatedUser(getRequestHeaders())
    return listTickets(db, data)
  })

export const getTicketDetailFn = createServerFn({ method: 'GET' })
  .validator((input: { ticketId: string }) =>
    getTicketDetailInputSchema.parse(input),
  )
  .handler(async ({ data }): Promise<TicketDetailResult | null> => {
    await requireAuthenticatedUser(getRequestHeaders())
    return getTicketDetail(db, data.ticketId)
  })

export const correctTicketTriageFn = createServerFn({ method: 'POST' })
  .validator((input: CorrectTicketTriageFnInput): CorrectTicketTriageFnInput =>
    correctTicketTriageFnInputSchema.parse(input),
  )
  .handler(async ({ data }): Promise<CorrectTicketTriageResult> => {
    const currentUser = await requireAuthenticatedUser(getRequestHeaders())
    return correctTicketTriage(db, {
      ...data,
      actorUserId: currentUser.id,
    })
  })

export const updateTicketStatusFn = createServerFn({ method: 'POST' })
  .validator((input: UpdateTicketStatusFnInput): UpdateTicketStatusFnInput =>
    updateTicketStatusFnInputSchema.parse(input),
  )
  .handler(async ({ data }): Promise<UpdateTicketStatusFnResult> => {
    const currentUser = await requireAuthenticatedUser(getRequestHeaders())
    const result = await updateTicketStatus(db, {
      ...data,
      actorUserId: currentUser.id,
    })

    let notification: NotifyReporterStatusChangeResult | null = null
    if (result.statusChanged) {
      try {
        notification = await notifyReporterStatusChange({
          chatId: result.telegramChatId,
          ticketCode: result.ticket.ticketCode,
          ringkasanMasalah: result.ticket.ringkasanMasalah,
          oldStatus: result.oldStatus,
          newStatus: result.newStatus,
          catatanPenyelesaian: result.ticket.catatanPenyelesaian,
        })
      } catch (error) {
        // Kegagalan pengiriman Telegram tidak boleh membatalkan pembaruan status tiket yang sudah tersimpan
        logger.warn(
          {
            error,
            ticketId: result.ticket.id,
            ticketCode: result.ticket.ticketCode,
          },
          'Unexpected error while sending Telegram status notification',
        )
        notification = { sent: false, reason: 'api_error' }
      }
    }

    return {
      ticket: result.ticket,
      oldStatus: result.oldStatus,
      newStatus: result.newStatus,
      statusChanged: result.statusChanged,
      notification,
    }
  })
