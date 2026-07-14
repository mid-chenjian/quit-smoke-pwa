import { DB_VERSION } from '../storage/db'
import type { AppRepository, BackupInput } from '../storage/repository'
import type {
  Achievement,
  AppBackup,
  CravingRecord,
  DailyRecord,
  DailySettlement,
  PlanState,
  UserSettings,
  ValidationIssue,
  ValidationResult,
} from '../types'
import { recalculateAchievement } from '../utils/achievement'
import { parseLocalDate } from '../utils/date'
import {
  validateDailyRecord,
  validatePlanState,
  settlementMatchesPlanSnapshot,
  validateSettings,
  validateSettlement,
} from '../utils/validation'
import { deriveQuitTimeline } from './settlementService'

type UnknownRecord = Record<string, unknown>

function issue(path: string, message: string): ValidationIssue {
  return { path, message }
}

function isObject(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAdjustment(value: unknown): boolean {
  return value === null || value === 'extended' || value === 'slowed_down'
}

function isSettings(value: unknown): value is UserSettings {
  if (!isObject(value)) return false
  return (
    typeof value.baselineCigarettes === 'number' &&
    typeof value.cigarettePrice === 'number' &&
    typeof value.reductionInterval === 'number' &&
    typeof value.quitStartDate === 'string'
  )
}

function isPlanState(value: unknown): value is PlanState {
  if (!isObject(value) || !Array.isArray(value.phases)) return false
  return value.phases.every((phase) => (
    isObject(phase) &&
    typeof phase.id === 'string' &&
    typeof phase.quota === 'number' &&
    typeof phase.startDate === 'string' &&
    (typeof phase.endDate === 'string' || phase.endDate === null) &&
    (phase.origin === 'initial' ||
      phase.origin === 'scheduled' ||
      phase.origin === 'extended' ||
      phase.origin === 'slowed_down') &&
    (typeof phase.reason === 'undefined' || typeof phase.reason === 'string') &&
    Number.isFinite(phase.baselineSnapshot) &&
    Number.isFinite(phase.priceSnapshot) &&
    isAdjustment(phase.adjustmentApplied)
  ))
}

function isDailyRecord(value: unknown): value is DailyRecord {
  if (!isObject(value) || !Array.isArray(value.entries)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.date === 'string' &&
    typeof value.count === 'number' &&
    typeof value.settled === 'boolean' &&
    value.entries.every((entry) => (
      isObject(entry) &&
      typeof entry.time === 'string' &&
      (typeof entry.note === 'undefined' || typeof entry.note === 'string')
    ))
  )
}

function isDailySettlement(value: unknown): value is DailySettlement {
  if (!isObject(value)) return false
  return (
    typeof value.date === 'string' &&
    typeof value.count === 'number' &&
    typeof value.quota === 'number' &&
    typeof value.phaseId === 'string' &&
    typeof value.metQuota === 'boolean' &&
    typeof value.smokeFree === 'boolean' &&
    typeof value.moneySaved === 'number' &&
    isAdjustment(value.adjustmentApplied) &&
    (typeof value.planStateBefore === 'undefined' || isPlanState(value.planStateBefore))
  )
}

function isCravingRecord(value: unknown): value is CravingRecord {
  if (!isObject(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.date === 'string' &&
    typeof value.time === 'string' &&
    typeof value.intensity === 'number' &&
    typeof value.copingMethod === 'string' &&
    typeof value.resolved === 'boolean'
  )
}

function isAchievement(value: unknown): value is Achievement {
  if (!isObject(value) || !Array.isArray(value.badges)) return false
  const integerFields: unknown[] = [
    value.recordStreak,
    value.quotaStreak,
    value.smokeFreeStreak,
    value.longestRecordStreak,
    value.longestQuotaStreak,
    value.longestSmokeFreeStreak,
  ]
  return (
    integerFields.every((field) => (
      typeof field === 'number' &&
      Number.isInteger(field) &&
      field >= 0
    )) &&
    typeof value.totalMoneySaved === 'number' &&
    Number.isFinite(value.totalMoneySaved) &&
    typeof value.lastSettledDate === 'string' &&
    (value.quitStartedAt === null || typeof value.quitStartedAt === 'string') &&
    typeof value.quitStartedAtEstimated === 'boolean' &&
    value.badges.every((badge) => typeof badge === 'string')
  )
}

function safeValidation(
  callback: () => ValidationResult,
  path: string,
): ValidationIssue[] {
  try {
    return callback().issues.map((item) => issue(`${path}.${item.path}`, item.message))
  } catch {
    return [issue(path, 'Invalid value')]
  }
}

function hasValidDate(value: string): boolean {
  try {
    parseLocalDate(value)
    return true
  } catch {
    return false
  }
}

export function validateBackup(value: unknown): ValidationResult {
  const issues: ValidationIssue[] = []
  if (!isObject(value)) {
    return { ok: false, issues: [issue('backup', 'Backup must be an object')] }
  }

  if (value.version !== DB_VERSION) issues.push(issue('version', 'Unsupported backup version'))
  if (
    typeof value.exportedAt !== 'string' ||
    Number.isNaN(new Date(value.exportedAt).getTime())
  ) {
    issues.push(issue('exportedAt', 'Invalid export timestamp'))
  }
  if (typeof value.initialized !== 'boolean') {
    issues.push(issue('initialized', 'Initialized must be a boolean'))
  }

  const initialized = value.initialized === true
  if (initialized) {
    if (!isSettings(value.settings)) {
      issues.push(issue('settings', 'Initialized backup requires settings'))
    } else {
      issues.push(...safeValidation(
        () => validateSettings(value.settings as UserSettings),
        'settings',
      ))
    }
  } else if (value.settings !== null) {
    issues.push(issue('settings', 'Uninitialized backup must not have settings'))
  }

  if (!isPlanState(value.planState)) {
    issues.push(issue('planState', 'Invalid plan state'))
  } else {
    issues.push(...safeValidation(
      () => validatePlanState(value.planState as PlanState),
      'planState',
    ))
    if (initialized && value.planState.phases.length === 0) {
      issues.push(issue('planState.phases', 'Initialized backup requires a usable plan'))
    }
  }

  if (!isAchievement(value.achievement)) {
    issues.push(issue('achievement', 'Invalid achievement'))
  } else {
    if (value.achievement.lastSettledDate && !hasValidDate(value.achievement.lastSettledDate)) {
      issues.push(issue('achievement.lastSettledDate', 'Invalid settlement date'))
    }
    if (
      value.achievement.quitStartedAt !== null &&
      Number.isNaN(new Date(value.achievement.quitStartedAt).getTime())
    ) {
      issues.push(issue('achievement.quitStartedAt', 'Invalid quit timestamp'))
    }
  }

  const records = Array.isArray(value.records) ? value.records : null
  const settlements = Array.isArray(value.settlements) ? value.settlements : null
  const cravingRecords = Array.isArray(value.cravingRecords) ? value.cravingRecords : null
  if (!records) issues.push(issue('records', 'Records must be an array'))
  if (!settlements) issues.push(issue('settlements', 'Settlements must be an array'))
  if (!cravingRecords) issues.push(issue('cravingRecords', 'Craving records must be an array'))
  if (!records || !settlements || !cravingRecords) {
    return { ok: issues.length === 0, issues }
  }
  const planState = value.planState
  if (!isPlanState(planState)) return { ok: false, issues }

  const recordsByDate = new Map<string, DailyRecord>()
  records.forEach((record, index) => {
    if (!isDailyRecord(record)) {
      issues.push(issue(`records[${index}]`, 'Invalid daily record'))
      return
    }
    if (recordsByDate.has(record.date)) {
      issues.push(issue(`records[${index}].date`, 'Daily record dates must be unique'))
    }
    recordsByDate.set(record.date, record)
    issues.push(...safeValidation(
      () => validateDailyRecord(record),
      `records[${index}]`,
    ))
  })

  const settlementDates = new Set<string>()
  settlements.forEach((settlement, index) => {
    if (!isDailySettlement(settlement)) {
      issues.push(issue(`settlements[${index}]`, 'Invalid settlement'))
      return
    }
    issues.push(...safeValidation(
      () => validateSettlement(settlement),
      `settlements[${index}]`,
    ))
    if (!hasValidDate(settlement.date)) {
      issues.push(issue(`settlements[${index}].date`, 'Invalid settlement date'))
    }
    if (
      !Number.isInteger(settlement.count) ||
      settlement.count < 0 ||
      !Number.isInteger(settlement.quota) ||
      settlement.quota < 0 ||
      !Number.isFinite(settlement.moneySaved) ||
      settlement.moneySaved < 0 ||
      !settlement.phaseId
    ) {
      issues.push(issue(`settlements[${index}]`, 'Invalid settlement values'))
    }
    if (settlement.metQuota !== settlement.count <= settlement.quota) {
      issues.push(issue(`settlements[${index}].metQuota`, 'Quota result is inconsistent'))
    }
    if (settlement.smokeFree !== (settlement.count === 0)) {
      issues.push(issue(`settlements[${index}].smokeFree`, 'Smoke-free result is inconsistent'))
    }
    if (
      settlement.adjustmentApplied === null &&
      settlement.planStateBefore !== undefined
    ) {
      issues.push(issue(
        `settlements[${index}].planStateBefore`,
        'A plan snapshot requires an adjustment',
      ))
    }
    if (
      settlement.adjustmentApplied !== null &&
      settlement.planStateBefore === undefined
    ) {
      issues.push(issue(
        `settlements[${index}].planStateBefore`,
        'An adjustment requires a plan snapshot',
      ))
    }
    if (settlementDates.has(settlement.date)) {
      issues.push(issue(`settlements[${index}].date`, 'Settlement dates must be unique'))
    }
    settlementDates.add(settlement.date)

    const record = recordsByDate.get(settlement.date)
    if (!record || record.count !== settlement.count || !record.settled) {
      issues.push(issue(`settlements[${index}]`, 'Settlement must match a locked daily record'))
    }
    if (settlement.planStateBefore) {
      issues.push(...safeValidation(
        () => validatePlanState(settlement.planStateBefore!),
        `settlements[${index}].planStateBefore`,
      ))
    }
    if (!settlementMatchesPlanSnapshot(settlement, planState)) {
      issues.push(issue(`settlements[${index}]`, 'Settlement phase/date/quota/money is not explained by a plan'))
    }
  })

  recordsByDate.forEach((record) => {
    if (record.settled !== settlementDates.has(record.date)) {
      issues.push(issue(`records.${record.date}.settled`, 'Record lock does not match settlement'))
    }
  })

  const cravingIds = new Set<string>()
  cravingRecords.forEach((craving, index) => {
    if (!isCravingRecord(craving)) {
      issues.push(issue(`cravingRecords[${index}]`, 'Invalid craving record'))
      return
    }
    if (
      !craving.id ||
      !hasValidDate(craving.date) ||
      !Number.isInteger(craving.intensity) ||
      craving.intensity < 1 ||
      craving.intensity > 10
    ) {
      issues.push(issue(`cravingRecords[${index}]`, 'Invalid craving record values'))
    }
    if (cravingIds.has(craving.id)) {
      issues.push(issue(`cravingRecords[${index}].id`, 'Craving record IDs must be unique'))
    }
    cravingIds.add(craving.id)
  })

  return { ok: issues.length === 0, issues }
}

export async function exportBackup(repo: AppRepository): Promise<AppBackup> {
  return repo.exportBackup()
}

export async function importBackup(
  repo: AppRepository,
  backup: BackupInput,
): Promise<void> {
  const validation = validateBackup(backup)
  if (!validation.ok) {
    throw new Error(`Invalid backup: ${validation.issues.map((item) => item.path).join(', ')}`)
  }

  const timeline = deriveQuitTimeline(
    backup.settlements,
    new Map(backup.records.map((record) => [record.date, record])),
  )
  const normalizedBackup: AppBackup = {
    ...backup,
    achievement: recalculateAchievement(backup.settlements, {
      ...backup.achievement,
      ...timeline,
    }),
  }
  await repo.runReadWriteTransaction(async (tx) => {
    await tx.clearBusinessStores()
    await tx.bulkPutBackup(normalizedBackup)
  })
}
