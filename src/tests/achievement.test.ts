import { describe, expect, it } from 'vitest'
import type { Achievement, DailySettlement } from '../types'
import { recalculateAchievement } from '../utils/achievement'

const baseAchievement: Achievement = {
  recordStreak: 0,
  quotaStreak: 0,
  smokeFreeStreak: 0,
  longestRecordStreak: 0,
  longestQuotaStreak: 0,
  longestSmokeFreeStreak: 0,
  totalMoneySaved: 0,
  lastSettledDate: '',
  quitStartedAt: null,
  quitStartedAtEstimated: false,
  badges: ['quit_success'],
}

const settlement = (date: string, count: number): DailySettlement => ({
  date,
  count,
  quota: 3,
  phaseId: 'phase-1',
  metQuota: count <= 3,
  smokeFree: count === 0,
  moneySaved: 10,
  adjustmentApplied: null,
})

describe('achievement calculation', () => {
  it('breaks current streaks across missing settlement dates', () => {
    const result = recalculateAchievement(
      [settlement('2026-07-14', 0), settlement('2026-07-16', 0)],
      baseAchievement,
    )
    expect(result.quotaStreak).toBe(1)
    expect(result.longestQuotaStreak).toBe(1)
  })

  it('keeps historical badges when the current quit timeline is reset', () => {
    const result = recalculateAchievement(
      [settlement('2026-07-14', 0), settlement('2026-07-15', 1)],
      { ...baseAchievement, quitStartedAt: null },
    )
    expect(result.badges).toContain('quit_success')
    expect(result.totalMoneySaved).toBe(20)
  })
})
