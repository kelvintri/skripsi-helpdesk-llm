import { describe, expect, it } from 'vitest'

import {
  TICKET_STATUSES,
  USER_ROLES,
  canTransitionTicketStatus,
  formatTicketCode,
} from './ticket'

describe('Format Nomor Tiket (TKT-YYYY-0001)', () => {
  it('memformat nomor urut dengan padding minimal 4 digit', () => {
    expect(formatTicketCode(2026, 1)).toBe('TKT-2026-0001')
    expect(formatTicketCode(2026, 42)).toBe('TKT-2026-0042')
    expect(formatTicketCode(2027, 9999)).toBe('TKT-2027-9999')
    expect(formatTicketCode(2027, 10000)).toBe('TKT-2027-10000')
  })

  it('menolak tahun atau nomor urut tidak valid', () => {
    expect(() => formatTicketCode(1999, 1)).toThrow(RangeError)
    expect(() => formatTicketCode(2026, 0)).toThrow(RangeError)
    expect(() => formatTicketCode(2026, -5)).toThrow(RangeError)
  })
})

describe('Konstanta Peran dan Transisi Status Tiket', () => {
  it('memiliki tepat 2 peran web dan 4 status tiket sesuai rancangan', () => {
    expect(USER_ROLES).toEqual(['it_support', 'manager_it'])
    expect(TICKET_STATUSES).toEqual([
      'open',
      'in_progress',
      'resolved',
      'cancelled',
    ])
  })

  it('memvalidasi transisi status operasional', () => {
    expect(canTransitionTicketStatus('open', 'in_progress')).toBe(true)
    expect(canTransitionTicketStatus('in_progress', 'resolved')).toBe(true)
    expect(canTransitionTicketStatus('open', 'cancelled')).toBe(true)
    expect(canTransitionTicketStatus('resolved', 'cancelled')).toBe(false)
    expect(canTransitionTicketStatus('cancelled', 'resolved')).toBe(false)
    expect(canTransitionTicketStatus('resolved', 'in_progress')).toBe(true)
  })
})
