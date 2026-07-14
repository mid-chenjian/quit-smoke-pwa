import type {
  Achievement,
  DailyRecord,
  DailySettlement,
  PlanState,
  UserSettings,
} from '../types'
import { daysBetween, toLocalTimestamp } from './date'
import {
  extendCurrentPhase,
  findCurrentPhase,
  getQuotaForDate,
  rebuildFromCurrentSlower,
} from './plan'

export function createSettlement(
  record: DailyRecord,
  planState: PlanState,
  settings: UserSettings,
): DailySettlement {
  const { quota, phaseId } = getQuotaForDate(planState.phases, record.date)
  const phase = findCurrentPhase(planState.phases, record.date)
  const baseline = phase?.baselineSnapshot ?? settings.baselineCigarettes
  const price = phase?.priceSnapshot ?? settings.cigarettePrice
  return {
    date: record.date,
    count: record.count,
    quota,
    phaseId,
    metQuota: record.count <= quota,
    smokeFree: record.count === 0,
    moneySaved: Math.max(0, baseline - record.count) * price,
    adjustmentApplied: null,
  }
}

function consecutiveOverCount(settlements: DailySettlement[], today: string): number {
  const sorted = [...settlements].sort((a, b) => b.date.localeCompare(a.date))
  if (sorted[0]?.date !== today) return 0
  let count = 0
  let previousDate = ''
  for (const settlement of sorted) {
    if (!settlement.metQuota) {
      if (previousDate && daysBetween(settlement.date, previousDate) !== 1) break
      count += 1
      previousDate = settlement.date
    } else {
      break
    }
  }
  return count
}

function hasThreeConsecutiveDates(settlements: DailySettlement[]): boolean {
  const sorted = [...settlements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  return sorted.length === 3 &&
    daysBetween(sorted[1].date, sorted[0].date) === -1 &&
    daysBetween(sorted[2].date, sorted[1].date) === -1
}

export function applyAdjustmentRules(
  settlements: DailySettlement[],
  planState: PlanState,
  settings: UserSettings,
  today: string,
): { newPlanState: PlanState; advice: string | null; adjustmentType: 'extended' | 'slowed_down' | null } {
  const currentPhase = findCurrentPhase(planState.phases, today)
  if (!currentPhase) return { newPlanState: planState, advice: '当前日期暂不在计划范围内。', adjustmentType: null }

  const overDays = consecutiveOverCount(settlements, today)
  if (currentPhase.adjustmentApplied !== null) {
    return {
      newPlanState: planState,
      advice: overDays >= 3
        ? '当前阶段已经调整过，先保持这个节奏，不再重复调整。'
        : null,
      adjustmentType: null,
    }
  }

  if (overDays >= 3) {
    const currentDuration = currentPhase.endDate
      ? daysBetween(currentPhase.startDate, currentPhase.endDate) + 1
      : settings.reductionInterval
    const newInterval = Math.min(30, Math.max(settings.reductionInterval, currentDuration + 2))
    return {
      newPlanState: rebuildFromCurrentSlower(
        planState,
        settings,
        newInterval,
        `连续${overDays}天超标，降低节奏到每${newInterval}天`,
        today,
      ),
      advice: `最近连续${overDays}天超标，已将节奏调整为每${newInterval}天减1支。`,
      adjustmentType: 'slowed_down',
    }
  }

  const recent = [...settlements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  const occasionalOver = recent.filter((settlement) => !settlement.metQuota).length
  if (recent.length === 3 && hasThreeConsecutiveDates(recent) && occasionalOver > 0) {
    return {
      newPlanState: extendCurrentPhase(
        planState,
        3,
        `最近3天中有${occasionalOver}天超标，延长3天`,
        today,
      ),
      advice: `最近有${occasionalOver}天超标，当前阶段已延长3天。`,
      adjustmentType: 'extended',
    }
  }

  return { newPlanState: planState, advice: null, adjustmentType: null }
}

function timestampFromRecordEntry(date: string, time: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return toLocalTimestamp(new Date(year, month - 1, day, hours, minutes))
}

export function detectQuitOrRelapse(
  settlement: DailySettlement,
  previousRecord: DailyRecord | null,
  planState: PlanState,
  achievement: Achievement,
): { quitStartedAt: string | null; quitStartedAtEstimated: boolean; relapsed: boolean } {
  const phase = findCurrentPhase(planState.phases, settlement.date)
  if (phase?.quota === 0 && settlement.smokeFree) {
    if (achievement.quitStartedAt) {
      return {
        quitStartedAt: achievement.quitStartedAt,
        quitStartedAtEstimated: achievement.quitStartedAtEstimated,
        relapsed: false,
      }
    }
    if (previousRecord?.entries.length) {
      const last = previousRecord.entries.at(-1)!
      return {
        quitStartedAt: timestampFromRecordEntry(previousRecord.date, last.time),
        quitStartedAtEstimated: false,
        relapsed: false,
      }
    }
    return {
      quitStartedAt: timestampFromRecordEntry(settlement.date, '00:00'),
      quitStartedAtEstimated: true,
      relapsed: false,
    }
  }

  if (achievement.quitStartedAt && settlement.count > 0) {
    return { quitStartedAt: null, quitStartedAtEstimated: false, relapsed: true }
  }

  return {
    quitStartedAt: achievement.quitStartedAt,
    quitStartedAtEstimated: achievement.quitStartedAtEstimated,
    relapsed: false,
  }
}
