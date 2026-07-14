import { v4 as uuid } from 'uuid'
import { DB_VERSION } from '../storage/db'
import type { AppRepository } from '../storage/repository'
import { emptyAchievement, type PlanPhase, type PlanState, type UserSettings } from '../types'
import { addDays, getLocalDate } from '../utils/date'
import { findCurrentPhase, generateInitialPhases } from '../utils/plan'
import { validateSettings } from '../utils/validation'

export type UpdateSettingsAndPlanResult =
  | { status: 'updated' }
  | { status: 'rejected'; reason: string }

function rebuildFuturePlan(
  planState: PlanState,
  settings: UserSettings,
  today: string,
): PlanState {
  const current = findCurrentPhase(planState.phases, today)
  if (!current) return { phases: generateInitialPhases(settings) }

  const currentIndex = planState.phases.findIndex((phase) => phase.id === current.id)
  const historical = planState.phases.slice(0, currentIndex)
  if (current.startDate < today) {
    historical.push({
      ...current,
      endDate: addDays(today, -1),
    })
  }

  const future: PlanPhase[] = []
  for (let step = 0; step <= current.quota; step += 1) {
    const quota = current.quota - step
    const startDate = addDays(today, step * settings.reductionInterval)
    future.push({
      id: uuid(),
      quota,
      startDate,
      endDate: quota === 0
        ? null
        : addDays(startDate, settings.reductionInterval - 1),
      origin: 'scheduled',
      baselineSnapshot: settings.baselineCigarettes,
      priceSnapshot: settings.cigarettePrice,
      adjustmentApplied: null,
    })
  }

  return { phases: [...historical, ...future] }
}

function validateSettingsSafely(settings: UserSettings): {
  ok: boolean
  reason: string
} {
  try {
    const validation = validateSettings(settings)
    return {
      ok: validation.ok,
      reason: validation.issues.map((issue) => issue.message).join('; '),
    }
  } catch {
    return { ok: false, reason: 'Settings are invalid' }
  }
}

export async function updateSettingsAndPlan(
  repo: AppRepository,
  settings: UserSettings,
): Promise<UpdateSettingsAndPlanResult> {
  return repo.runReadWriteTransaction(async (tx) => {
    const validation = validateSettingsSafely(settings)
    if (!validation.ok) {
      return {
        status: 'rejected',
        reason: validation.reason,
      }
    }

    const state = await tx.getAppState()
    if (!state.initialized) {
      await tx.clearBusinessStores()
      await tx.putSettings(settings)
      await tx.putPlanState({ phases: generateInitialPhases(settings) })
      await tx.putAchievement(emptyAchievement)
      await tx.putMeta({ initialized: true, version: DB_VERSION })
      return { status: 'updated' }
    }

    const today = getLocalDate()
    const todaySettlement = await tx.getSettlement(today)
    if (state.todayRecord?.settled && !todaySettlement) {
      return {
        status: 'rejected',
        reason: 'Today record is locked but settlement is missing',
      }
    }
    if (todaySettlement) {
      return {
        status: 'rejected',
        reason: 'Reopen today settlement before changing settings',
      }
    }

    await tx.putSettings(settings)
    await tx.putPlanState(rebuildFuturePlan(state.planState, settings, today))
    await tx.putMeta({ initialized: true, version: DB_VERSION })
    return { status: 'updated' }
  })
}
