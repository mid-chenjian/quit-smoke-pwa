import { describe, expect, it } from 'vitest'
import type { PlanState, UserSettings } from '../types'
import {
  extendCurrentPhase,
  findCurrentPhase,
  generateInitialPhases,
  rebuildFromCurrentSlower,
} from '../utils/plan'
import { addDays } from '../utils/date'

const settings: UserSettings = {
  baselineCigarettes: 3,
  cigarettePrice: 15,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

describe('plan phases', () => {
  it('generates every quota down to zero with contiguous dates', () => {
    const phases = generateInitialPhases(settings)

    expect(phases.map((phase) => phase.quota)).toEqual([3, 2, 1, 0])
    expect(phases.at(-1)?.endDate).toBeNull()
    phases.slice(1).forEach((phase, index) => {
      expect(phase.startDate).toBe(addDays(phases[index].endDate!, 1))
    })
  })

  it('does not invent a last phase before the plan starts', () => {
    const phases = generateInitialPhases(settings)
    expect(findCurrentPhase(phases, '2026-07-13')).toBeNull()
  })

  it('extends the current phase and shifts only future phases', () => {
    const planState = { phases: generateInitialPhases(settings) }
    const extended = extendCurrentPhase(planState, 3, '测试延长', '2026-07-14')

    expect(extended.phases[0].endDate).toBe('2026-07-19')
    expect(extended.phases[1].startDate).toBe('2026-07-20')
  })

  it('slows down from the current quota without overlapping phases', () => {
    const planState: PlanState = { phases: generateInitialPhases(settings) }
    const slowed = rebuildFromCurrentSlower(planState, settings, 5, '测试减速', '2026-07-17')

    const current = slowed.phases.find((phase) => phase.endDate === '2026-07-17')
    const next = slowed.phases.find((phase) => phase.startDate === '2026-07-18')
    expect(current?.quota).toBe(2)
    expect(next?.quota).toBe(2)
    expect(next?.endDate).toBe('2026-07-22')
  })
})
