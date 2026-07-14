import { describe, expect, it } from 'vitest'
import type {
  Achievement,
  DailyRecord,
  DailySettlement,
  PlanState,
  UserSettings,
} from '../types'
import {
  applyAdjustmentRules,
  createSettlement,
  detectQuitOrRelapse,
} from '../utils/settlement'
import { generateInitialPhases } from '../utils/plan'

const settings: UserSettings = {
  baselineCigarettes: 3,
  cigarettePrice: 10,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}
const planState: PlanState = { phases: generateInitialPhases(settings) }
const achievement: Achievement = {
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
  badges: [],
}

function settlement(date: string, count: number, quota = 3): DailySettlement {
  return {
    date,
    count,
    quota,
    phaseId: 'phase-1',
    metQuota: count <= quota,
    smokeFree: count === 0,
    moneySaved: Math.max(0, (3 - count) * 10),
    adjustmentApplied: null,
  }
}

describe('settlement rules', () => {
  it('uses phase snapshots for quota and saved money', () => {
    const record: DailyRecord = {
      id: 'record-1',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    }
    const result = createSettlement(record, planState, settings)
    expect(result.quota).toBe(3)
    expect(result.moneySaved).toBe(20)
  })

  it('gives three consecutive over-quota days priority over an occasional extension', () => {
    const currentPlan = {
      phases: planState.phases.map((phase) => ({ ...phase, adjustmentApplied: null })),
    }
    const result = applyAdjustmentRules(
      [
        settlement('2026-07-14', 4),
        settlement('2026-07-15', 4),
        settlement('2026-07-16', 4),
      ],
      currentPlan,
      settings,
      '2026-07-16',
    )
    expect(result.adjustmentType).toBe('slowed_down')
    expect(result.newPlanState.phases.some((phase) => phase.endDate === '2026-07-16')).toBe(true)
  })

  it('does not apply a second automatic adjustment to an adjusted phase', () => {
    const adjusted = {
      phases: planState.phases.map((phase, index) => (
        index === 0 ? { ...phase, adjustmentApplied: 'extended' as const } : phase
      )),
    }
    const result = applyAdjustmentRules(
      [settlement('2026-07-14', 4), settlement('2026-07-15', 4), settlement('2026-07-16', 4)],
      adjusted,
      settings,
      '2026-07-16',
    )
    expect(result.adjustmentType).toBeNull()
    expect(result.advice).toContain('调整')
  })

  it('marks an inferred quit start when there is no previous-day record', () => {
    const zeroPhasePlan = {
      phases: [{
        ...planState.phases.at(-1)!,
        startDate: '2026-07-14',
        endDate: null,
        quota: 0,
      }],
    }
    const result = detectQuitOrRelapse(
      settlement('2026-07-14', 0, 0),
      null,
      zeroPhasePlan,
      achievement,
    )
    expect(result.quitStartedAtEstimated).toBe(true)
    expect(result.quitStartedAt).toMatch(/2026-07-14T00:00:00[+-]\d{2}:\d{2}/)
  })
})
