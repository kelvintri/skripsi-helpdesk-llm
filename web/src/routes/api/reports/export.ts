import { createFileRoute } from '@tanstack/react-router'

import { db } from '#/db'
import { logger } from '#/lib/logger'
import { HttpAuthError, requireManagerUser } from '#/server/auth-guard'
import {
  ReportValidationError,
  buildTicketsCsv,
  parseReportDateRange,
} from '#/server/reports/report-service'

export const Route = createFileRoute('/api/reports/export')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireManagerUser(request.headers)
        } catch (error) {
          if (error instanceof HttpAuthError) {
            logger.warn(
              { status: error.status },
              'Blocked unauthorized CSV report export request',
            )
            return Response.json(
              { ok: false, error: error.message },
              { status: error.status },
            )
          }
          logger.error(
            { error },
            'Unexpected error while verifying manager authorization for CSV export',
          )
          return Response.json(
            { ok: false, error: 'Gagal memverifikasi otorisasi pengguna.' },
            { status: 500 },
          )
        }

        const searchParams = new URL(request.url).searchParams
        let range
        try {
          range = parseReportDateRange({
            startDate: searchParams.get('startDate'),
            endDate: searchParams.get('endDate'),
          })
        } catch (error) {
          if (error instanceof ReportValidationError) {
            return Response.json(
              { ok: false, error: error.message },
              { status: 400 },
            )
          }
          throw error
        }

        try {
          const csv = await buildTicketsCsv(db, range)
          return new Response(csv, {
            status: 200,
            headers: {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition':
                'attachment; filename="laporan-helpdesk-ptxyz.csv"',
              'Cache-Control': 'no-store',
            },
          })
        } catch (error) {
          logger.error(
            {
              error,
              startDate: range.startDate,
              endDate: range.endDate,
            },
            'Failed to generate service report CSV export',
          )
          return Response.json(
            { ok: false, error: 'Gagal membuat berkas ekspor CSV.' },
            { status: 500 },
          )
        }
      },
    },
  },
})
