import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'

import { db } from '#/db'
import { requireManagerUser } from '#/server/auth-guard'
import {
  getServiceReport,
  parseReportDateRange,
  reportDateRangeInputSchema,
  type ReportDateRangeInput,
  type ServiceReportResult,
} from './report-service'

export const getServiceReportFn = createServerFn({ method: 'GET' })
  .validator((input: ReportDateRangeInput | undefined) =>
    reportDateRangeInputSchema.parse(input ?? {}),
  )
  .handler(async ({ data }): Promise<ServiceReportResult> => {
    const headers = getRequestHeaders()
    await requireManagerUser(headers)

    const range = parseReportDateRange(data)
    return getServiceReport(db, range)
  })
