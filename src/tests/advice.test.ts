import { describe, expect, it } from 'vitest'
import type { DailySettlement } from '../types'
import { getWeeklyAdvice } from '../data/advice'

const settlement = (date: string): DailySettlement => ({
  date,
  count: 1,
  quota: 3,
  phaseId: 'phase-1',
  metQuota: true,
  smokeFree: false,
  moneySaved: 20,
  adjustmentApplied: null,
})

describe('weekly advice', () => {
  it('returns advice every seven settled days', () => {
    const settlements = Array.from({ length: 7 }, (_, index) => (
      settlement(`2026-07-${String(index + 1).padStart(2, '0')}`)
    ))
    expect(getWeeklyAdvice(settlements)).toContain('7')
  })

  it('does not return advice before a seven-day checkpoint', () => {
    expect(getWeeklyAdvice([settlement('2026-07-01')])).toBeNull()
  })
})
