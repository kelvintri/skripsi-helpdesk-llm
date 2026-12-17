import { sql } from 'drizzle-orm'

import { formatTicketCode } from '../domain/ticket'
import type { Database } from './index'
import { ticketSequences } from './schema'

type SqlExecutor = Pick<Database, 'insert'>

/**
 * Membangkitkan nomor tiket tahunan secara atomik dan bebas race-condition (`TKT-YYYY-0001`).
 * Dapat dipanggil baik dengan instance `db` langsung maupun objek transaksi `tx`.
 */
export async function nextTicketCode(
  executor: SqlExecutor,
  year: number = new Date().getFullYear(),
): Promise<string> {
  const [row] = await executor
    .insert(ticketSequences)
    .values({ year, lastSeq: 1 })
    .onConflictDoUpdate({
      target: ticketSequences.year,
      set: {
        lastSeq: sql`${ticketSequences.lastSeq} + 1`,
      },
    })
    .returning({ lastSeq: ticketSequences.lastSeq })

  if (!row) {
    throw new Error(`Gagal membangkitkan nomor urut tiket untuk tahun ${year}`)
  }
  return formatTicketCode(year, row.lastSeq)
}
