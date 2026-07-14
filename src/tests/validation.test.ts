import { describe, expect, it } from 'vitest'
import { emptyAchievement, type DailyRecord, type PlanState, type UserSettings } from '../types'
import {
  validateAchievement,
  validateDailyRecord,
  validatePlanState,
  validateSettings,
} from '../utils/validation'
import { addDays, getLocalDate } from '../utils/date'

const validSettings: UserSettings = {
  baselineCigarettes: 15,
  cigarettePrice: 15,
  reductionInterval: 3,
  quitStartDate: '2020-01-01',
}

const validPlan: PlanState = {
  phases: [
    {
      id: 'phase-1',
      quota: 15,
      startDate: '2026-07-14',
      endDate: '2026-07-16',
      origin: 'initial',
      baselineSnapshot: 15,
      priceSnapshot: 15,
      adjustmentApplied: null,
    },
    {
      id: 'phase-0',
      quota: 0,
      startDate: '2026-07-17',
      endDate: null,
      origin: 'scheduled',
      baselineSnapshot: 15,
      priceSnapshot: 15,
      adjustmentApplied: null,
    },
  ],
}

describe('runtime validation', () => {
  it('accepts valid settings', () => {
    expect(validateSettings(validSettings)).toEqual({ ok: true, issues: [] })
  })

  it('rejects fractional and out-of-range settings', () => {
    expect(validateSettings({ ...validSettings, baselineCigarettes: 15.5 }).ok).toBe(false)
    expect(validateSettings({ ...validSettings, reductionInterval: 31 }).ok).toBe(false)
    expect(validateSettings({ ...validSettings, cigarettePrice: 0 }).ok).toBe(false)
  })

  it('accepts a plan start date in the future', () => {
    expect(validateSettings({
      ...validSettings,
      quitStartDate: addDays(getLocalDate(), 1),
    })).toEqual({ ok: true, issues: [] })
  })

  it('rejects record count that differs from entries', () => {
    const record: DailyRecord = {
      id: 'record-1',
      date: '2026-07-14',
      count: 1,
      entries: [],
      settled: false,
    }
    expect(validateDailyRecord(record).ok).toBe(false)
  })

  it('rejects invalid entry times', () => {
    const record: DailyRecord = {
      id: 'record-2',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '25:90' }],
      settled: false,
    }
    expect(validateDailyRecord(record).ok).toBe(false)
  })

  it('rejects overlapping, duplicated, or gapped plan phases', () => {
    expect(validatePlanState(validPlan)).toEqual({ ok: true, issues: [] })
    expect(
      validatePlanState({
        phases: [
          ...validPlan.phases,
          { ...validPlan.phases[1], id: 'phase-2', startDate: '2026-07-16' },
        ],
      }).ok,
    ).toBe(false)
  })

  it('rejects invalid plan phase snapshots', () => {
    expect(validatePlanState({
      phases: [
        {
          ...validPlan.phases[0],
          baselineSnapshot: Number.NaN,
        },
        validPlan.phases[1],
      ],
    }).ok).toBe(false)
  })

  it('returns validation errors instead of throwing on malformed stored data', () => {
    expect(() => validatePlanState({ phases: null } as unknown as PlanState)).not.toThrow()
    expect(validatePlanState({ phases: null } as unknown as PlanState).ok).toBe(false)

    expect(() => validateDailyRecord({ entries: null } as unknown as DailyRecord)).not.toThrow()
    expect(validateDailyRecord({ entries: null } as unknown as DailyRecord).ok).toBe(false)

    expect(() => validateAchievement({ ...emptyAchievement, badges: null } as unknown as typeof emptyAchievement)).not.toThrow()
    expect(validateAchievement({ ...emptyAchievement, badges: null } as unknown as typeof emptyAchievement).ok).toBe(false)
  })
})
