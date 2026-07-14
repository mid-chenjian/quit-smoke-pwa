import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  formatLocalDate,
  getLocalDate,
  hoursSince,
  parseLocalDate,
  toLocalTimestamp,
} from '../utils/date'

describe('date helpers', () => {
  it('formats a date in the local calendar without UTC drift', () => {
    expect(getLocalDate(new Date(2026, 6, 14, 0, 5))).toBe('2026-07-14')
  })

  it('adds days using calendar arithmetic', () => {
    expect(addDays('2026-07-14', 1)).toBe('2026-07-15')
    expect(addDays('2026-07-01', -1)).toBe('2026-06-30')
  })

  it('calculates date gaps from local dates', () => {
    expect(daysBetween('2026-07-14', '2026-07-17')).toBe(3)
    expect(parseLocalDate('2026-07-14').getHours()).toBe(12)
  })

  it('formats timestamps with an explicit local offset', () => {
    const timestamp = toLocalTimestamp(new Date(2026, 6, 14, 8, 30))
    expect(timestamp).toMatch(/2026-07-14T08:30:00[+-]\d{2}:\d{2}$/)
  })

  it('calculates elapsed hours from an ISO timestamp', () => {
    const now = Date.now()
    expect(hoursSince(new Date(now - 90 * 60 * 1000).toISOString())).toBeCloseTo(1.5, 1)
  })

  it('formats a Date as a local date string', () => {
    expect(formatLocalDate(new Date(2026, 0, 2))).toBe('2026-01-02')
  })
})
