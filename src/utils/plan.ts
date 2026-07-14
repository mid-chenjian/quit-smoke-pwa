import { v4 as uuid } from 'uuid'
import type { PlanPhase, PlanState, UserSettings } from '../types'
import { addDays } from './date'

export function generateInitialPhases(settings: UserSettings): PlanPhase[] {
  const phases: PlanPhase[] = []
  for (let step = 0; step <= settings.baselineCigarettes; step += 1) {
    const quota = settings.baselineCigarettes - step
    const startDate = addDays(settings.quitStartDate, step * settings.reductionInterval)
    const endDate = step < settings.baselineCigarettes
      ? addDays(startDate, settings.reductionInterval - 1)
      : null
    phases.push({
      id: uuid(),
      quota,
      startDate,
      endDate,
      origin: step === 0 ? 'initial' : 'scheduled',
      baselineSnapshot: settings.baselineCigarettes,
      priceSnapshot: settings.cigarettePrice,
      adjustmentApplied: null,
    })
  }
  return phases
}

export function findCurrentPhase(phases: PlanPhase[], date: string): PlanPhase | null {
  return phases.find((phase) => (
    date >= phase.startDate &&
    (phase.endDate === null || date <= phase.endDate)
  )) ?? null
}

export function getQuotaForDate(
  phases: PlanPhase[],
  date: string,
): { quota: number; phaseId: string } {
  const phase = findCurrentPhase(phases, date)
  return phase ? { quota: phase.quota, phaseId: phase.id } : { quota: 0, phaseId: '' }
}

export function extendCurrentPhase(
  planState: PlanState,
  extensionDays: number,
  reason: string,
  date: string,
): PlanState {
  const index = planState.phases.findIndex((phase) => (
    date >= phase.startDate &&
    (phase.endDate === null || date <= phase.endDate)
  ))
  const current = index >= 0 ? planState.phases[index] : undefined
  if (!current || current.adjustmentApplied !== null || current.endDate === null) return planState

  return {
    phases: planState.phases.map((phase, phaseIndex) => {
      if (phaseIndex < index) return phase
      if (phaseIndex === index) {
        if (phase.endDate === null) return phase
        return {
          ...phase,
          endDate: addDays(phase.endDate, extensionDays),
          origin: 'extended',
          reason,
          adjustmentApplied: 'extended',
        }
      }
      return {
        ...phase,
        startDate: addDays(phase.startDate, extensionDays),
        endDate: phase.endDate ? addDays(phase.endDate, extensionDays) : null,
      }
    }),
  }
}

export function rebuildFromCurrentSlower(
  planState: PlanState,
  settings: UserSettings,
  newInterval: number,
  reason: string,
  date: string,
): PlanState {
  const current = findCurrentPhase(planState.phases, date)
  if (!current) return planState

  const currentIndex = planState.phases.findIndex((phase) => phase.id === current.id)
  const preserved = planState.phases.slice(0, currentIndex).concat({
    ...current,
    endDate: date,
    adjustmentApplied: 'slowed_down',
    reason,
  })
  const firstNewDate = addDays(date, 1)
  const newPhases: PlanPhase[] = []

  for (let step = 0; step <= current.quota; step += 1) {
    const quota = current.quota - step
    const startDate = addDays(firstNewDate, step * newInterval)
    const endDate = step < current.quota ? addDays(startDate, newInterval - 1) : null
    newPhases.push({
      id: uuid(),
      quota,
      startDate,
      endDate,
      origin: 'slowed_down',
      reason,
      baselineSnapshot: settings.baselineCigarettes,
      priceSnapshot: settings.cigarettePrice,
      adjustmentApplied: step === 0 ? 'slowed_down' : null,
    })
  }

  return { phases: [...preserved, ...newPhases] }
}
