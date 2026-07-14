import { v4 as uuid } from 'uuid'
import type { AppRepository, TransactionScope } from '../storage/repository'
import type { DailyRecord, DailySettlement, SettlementResult } from '../types'
import { recalculateAchievement } from '../utils/achievement'
import { getWeeklyAdvice } from '../data/advice'
import { addDays, getLocalDate, parseLocalDate, toLocalTimestamp } from '../utils/date'
import {
  applyAdjustmentRules,
  createSettlement,
  detectQuitOrRelapse,
} from '../utils/settlement'
import { findCurrentPhase } from '../utils/plan'
import {
  settlementMatchesPlanSnapshot,
  validateAchievement,
  validateDailyRecord,
  validatePlanState,
  validateSettings,
  validateSettlement,
} from '../utils/validation'

export type ReopenSettlementResult =
  | { status: 'reopened' }
  | { status: 'rejected'; reason: string }

export type QuitTimeline = {
  quitStartedAt: string | null
  quitStartedAtEstimated: boolean
}

function rejected(reason: string): SettlementResult {
  return { status: 'rejected', reason }
}

function isValidLocalDate(date: string): boolean {
  try {
    parseLocalDate(date)
    return true
  } catch {
    return false
  }
}

function isToday(date: string): boolean {
  return isValidLocalDate(date) && date === getLocalDate()
}

function validationPasses(callback: () => boolean): boolean {
  try {
    return callback()
  } catch {
    return false
  }
}

function isValidRecord(record: DailyRecord): boolean {
  return (
    typeof record === 'object' &&
    record !== null &&
    typeof record.settled === 'boolean' &&
    Array.isArray(record.entries) &&
    record.entries.every((entry) => (
      typeof entry === 'object' &&
      entry !== null &&
      typeof entry.time === 'string' &&
      (typeof entry.note === 'undefined' || typeof entry.note === 'string')
    )) &&
    validationPasses(() => validateDailyRecord(record).ok)
  )
}

function timestampFromRecordEntry(date: string, time: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  return toLocalTimestamp(new Date(year, month - 1, day, hours, minutes))
}

export function deriveQuitTimeline(
  settlements: DailySettlement[],
  recordsByDate: ReadonlyMap<string, DailyRecord | undefined>,
): QuitTimeline {
  let quitStartedAt: string | null = null
  let quitStartedAtEstimated = false

  for (const settlement of [...settlements].sort((a, b) => a.date.localeCompare(b.date))) {
    if (settlement.quota === 0 && settlement.smokeFree && !quitStartedAt) {
      const previousRecord = recordsByDate.get(addDays(settlement.date, -1))
      const lastEntry = previousRecord?.entries.at(-1)
      if (previousRecord && lastEntry) {
        quitStartedAt = timestampFromRecordEntry(previousRecord.date, lastEntry.time)
      } else {
        quitStartedAt = timestampFromRecordEntry(settlement.date, '00:00')
        quitStartedAtEstimated = true
      }
    } else if (quitStartedAt && settlement.count > 0) {
      quitStartedAt = null
      quitStartedAtEstimated = false
    }
  }

  return { quitStartedAt, quitStartedAtEstimated }
}

async function hasConsistentSettlementRecords(
  tx: TransactionScope,
  settlements: DailySettlement[],
): Promise<boolean> {
  const records = await Promise.all(settlements.map((settlement) => tx.getRecord(settlement.date)))
  return records.every((record, index) => (
    record !== undefined &&
    record.settled &&
    record.count === settlements[index].count &&
    isValidRecord(record)
  ))
}

export async function commitSettlement(
  repo: AppRepository,
  date: string,
): Promise<SettlementResult> {
  return repo.runReadWriteTransaction(async (tx) => {
    if (!isValidLocalDate(date)) return rejected('Settlement date is invalid')
    if (date > getLocalDate()) return rejected('Settlement date cannot be in the future')
    const [state, existingSettlement] = await Promise.all([
      tx.getAppState(),
      tx.getSettlement(date),
    ])

    if (!validateAchievement(state.achievement).ok) {
      return rejected('Stored achievement is invalid')
    }
    if (existingSettlement) {
      const currentRecord = await tx.getRecord(date)
      if (
        !validateSettlement(existingSettlement).ok ||
        !settlementMatchesPlanSnapshot(existingSettlement, state.planState) ||
        !currentRecord ||
        !currentRecord.settled ||
        currentRecord.count !== existingSettlement.count ||
        !isValidRecord(currentRecord)
      ) {
        return rejected('Stored settlement is invalid')
      }
      return { status: 'already-settled', settlement: existingSettlement }
    }
    if (!state.initialized || !state.settings) {
      return rejected('App settings have not been initialized')
    }
    if (!validationPasses(() => validateSettings(state.settings!).ok)) {
      return rejected('Stored settings are invalid')
    }
    if (!validationPasses(() => validatePlanState(state.planState).ok)) {
      return rejected('Stored plan is invalid')
    }
    if (!findCurrentPhase(state.planState.phases, date)) {
      return rejected('No plan phase is available for this date')
    }

    const priorSettlements = await tx.listSettlements()
    if (priorSettlements.some((item) => item.date > date)) {
      return rejected('Cannot settle an earlier date after a later date is settled')
    }
    const earlierRecords = await tx.listRecords('0000-01-01', addDays(date, -1))
    if (earlierRecords.some((item) => !item.settled)) {
      return rejected('Settle earlier records first')
    }

    const existingRecord = await tx.getRecord(date)
    const record = existingRecord ?? {
      id: uuid(),
      date,
      count: 0,
      entries: [],
      settled: false,
    }

    if (record.date !== date) return rejected('Record date does not match settlement date')
    if (!isValidRecord(record)) return rejected('Daily record is invalid')
    if (record.settled) return rejected('Daily record is locked')

    const settlement = createSettlement(record, state.planState, state.settings)
    if (settlement.date !== date || settlement.phaseId === '') {
      return rejected('Settlement could not be created for this date')
    }

    const previousRecord = await tx.getRecord(addDays(date, -1))
    if (!priorSettlements.every((item) => (
      validateSettlement(item).ok &&
      settlementMatchesPlanSnapshot(item, state.planState)
    )) || !await hasConsistentSettlementRecords(tx, priorSettlements)) {
      return rejected('Stored settlement history is invalid')
    }
    if (previousRecord && !isValidRecord(previousRecord)) {
      return rejected('Stored record history is invalid')
    }
    const settlements = [...priorSettlements, settlement]
    const adjustment = applyAdjustmentRules(
      settlements,
      state.planState,
      state.settings,
      date,
    )
    const committedSettlement = adjustment.adjustmentType
      ? {
          ...settlement,
          adjustmentApplied: adjustment.adjustmentType,
          planStateBefore: state.planState,
        }
      : settlement
    const timeline = detectQuitOrRelapse(
      committedSettlement,
      previousRecord ?? null,
      adjustment.newPlanState,
      state.achievement,
    )
    const achievement = recalculateAchievement(
      [...priorSettlements, committedSettlement],
      {
        ...state.achievement,
        quitStartedAt: timeline.quitStartedAt,
        quitStartedAtEstimated: timeline.quitStartedAtEstimated,
      },
    )

    await tx.putSettlement(committedSettlement)
    await tx.putRecord({ ...record, settled: true })
    await tx.putPlanState(adjustment.newPlanState)
    await tx.putAchievement(achievement)

    return {
      status: 'committed',
      advice: adjustment.advice ?? getWeeklyAdvice([...priorSettlements, committedSettlement]),
      state: await tx.getAppState(),
    }
  })
}

export async function reopenSettlement(
  repo: AppRepository,
  date: string,
): Promise<ReopenSettlementResult> {
  return repo.runReadWriteTransaction(async (tx) => {
    if (!isToday(date)) return { status: 'rejected', reason: 'Settlement date must be today' }
    const [state, record, settlement] = await Promise.all([
      tx.getAppState(),
      tx.getRecord(date),
      tx.getSettlement(date),
    ])

    if (!record || !settlement) {
      return { status: 'rejected', reason: 'Settlement and record are both required' }
    }
    if (
      record.date !== date ||
      settlement.date !== date ||
      record.count !== settlement.count ||
      !record.settled
    ) {
      return { status: 'rejected', reason: 'Record and settlement do not match' }
    }
    if (
      !validateAchievement(state.achievement).ok ||
      !validateSettlement(settlement).ok ||
      !settlementMatchesPlanSnapshot(settlement, state.planState)
    ) {
      return { status: 'rejected', reason: 'Stored settlement or achievement is invalid' }
    }
    if (!isValidRecord(record)) {
      return { status: 'rejected', reason: 'Daily record is invalid' }
    }

    const remainingSettlements = (await tx.listSettlements())
      .filter((item) => item.date !== date)
    if (!remainingSettlements.every((item) => (
      validateSettlement(item).ok &&
      settlementMatchesPlanSnapshot(item, state.planState)
    )) || !await hasConsistentSettlementRecords(tx, remainingSettlements)) {
      return { status: 'rejected', reason: 'Stored settlement history is invalid' }
    }
    const timelineRecordDates = [...new Set(
      remainingSettlements.map((item) => addDays(item.date, -1)),
    )]
    const timelineRecords = new Map<string, DailyRecord | undefined>(
      await Promise.all(timelineRecordDates.map(async (recordDate) => [
        recordDate,
        await tx.getRecord(recordDate),
      ] as const)),
    )
    if ([...timelineRecords.values()].some((item) => item !== undefined && !isValidRecord(item))) {
      return { status: 'rejected', reason: 'Stored record history is invalid' }
    }
    const timeline = deriveQuitTimeline(remainingSettlements, timelineRecords)
    const achievement = recalculateAchievement(remainingSettlements, {
      ...state.achievement,
      ...timeline,
    })

    await tx.deleteSettlement(date)
    if (settlement.planStateBefore) {
      await tx.putPlanState(settlement.planStateBefore)
    }
    await tx.putRecord({ ...record, settled: false })
    await tx.putAchievement(achievement)

    return { status: 'reopened' }
  })
}
