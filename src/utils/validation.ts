import type {
  Achievement,
  DailyRecord,
  DailySettlement,
  PlanPhase,
  PlanState,
  UserSettings,
  ValidationIssue,
  ValidationResult,
} from '../types'
import { addDays, parseLocalDate } from './date'

function result(issues: ValidationIssue[]): ValidationResult {
  return { ok: issues.length === 0, issues }
}

function issue(path: string, message: string): ValidationIssue {
  return { path, message }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateSettings(value: UserSettings): ValidationResult {
  const issues: ValidationIssue[] = []
  if (!isRecord(value)) return result([issue('settings', '设置数据无效')])
  if (!Number.isInteger(value.baselineCigarettes) || value.baselineCigarettes < 1 || value.baselineCigarettes > 100) {
    issues.push(issue('baselineCigarettes', '基线烟量必须是1-100的整数'))
  }
  if (!Number.isInteger(value.reductionInterval) || value.reductionInterval < 1 || value.reductionInterval > 30) {
    issues.push(issue('reductionInterval', '减量间隔必须是1-30的整数'))
  }
  if (!Number.isFinite(value.cigarettePrice) || value.cigarettePrice < 0.01 || value.cigarettePrice > 1000) {
    issues.push(issue('cigarettePrice', '烟价必须是0.01-1000之间的有限数'))
  }
  try {
    parseLocalDate(value.quitStartDate)
  } catch {
    issues.push(issue('quitStartDate', '开始日期格式无效'))
  }
  return result(issues)
}

export function validateDailyRecord(value: DailyRecord): ValidationResult {
  const issues: ValidationIssue[] = []
  if (!isRecord(value)) return result([issue('record', '记录数据无效')])
  if (!Array.isArray(value.entries)) return result([issue('entries', '记录明细必须是数组')])
  if (!value.id) issues.push(issue('id', '记录缺少ID'))
  try {
    parseLocalDate(value.date)
  } catch {
    issues.push(issue('date', '记录日期格式无效'))
  }
  if (!Number.isInteger(value.count) || value.count < 0) {
    issues.push(issue('count', '吸烟支数必须是非负整数'))
  }
  if (value.count !== value.entries.length) {
    issues.push(issue('count', '吸烟支数必须等于明细数量'))
  }
  value.entries.forEach((entry, index) => {
    const time = typeof entry?.time === 'string' ? /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time) : false
    if (!time) issues.push(issue(`entries[${index}].time`, '吸烟时间必须是合法的HH:mm'))
    if (typeof entry?.note !== 'undefined' && typeof entry.note !== 'string') {
      issues.push(issue(`entries[${index}].note`, '备注必须是文本'))
    }
  })
  return result(issues)
}

export function validateSettlement(value: DailySettlement): ValidationResult {
  const issues: ValidationIssue[] = []
  if (!isRecord(value)) return result([issue('settlement', '结算数据无效')])
  try {
    parseLocalDate(value.date)
  } catch {
    issues.push(issue('date', '结算日期格式无效'))
  }
  if (!Number.isInteger(value.count) || value.count < 0) {
    issues.push(issue('count', '结算支数必须是非负整数'))
  }
  if (!Number.isInteger(value.quota) || value.quota < 0) {
    issues.push(issue('quota', '结算配额必须是非负整数'))
  }
  if (!value.phaseId) issues.push(issue('phaseId', '结算缺少阶段ID'))
  if (typeof value.metQuota !== 'boolean') issues.push(issue('metQuota', '达标状态无效'))
  if (typeof value.smokeFree !== 'boolean') issues.push(issue('smokeFree', '无烟状态无效'))
  if (value.metQuota !== (value.count <= value.quota)) {
    issues.push(issue('metQuota', '达标状态与支数/配额不一致'))
  }
  if (value.smokeFree !== (value.count === 0)) {
    issues.push(issue('smokeFree', '无烟状态与支数不一致'))
  }
  if (!Number.isFinite(value.moneySaved) || value.moneySaved < 0) {
    issues.push(issue('moneySaved', '省钱金额必须是有限非负数'))
  }
  if (value.adjustmentApplied !== null &&
      value.adjustmentApplied !== 'extended' &&
      value.adjustmentApplied !== 'slowed_down') {
    issues.push(issue('adjustmentApplied', '调整类型无效'))
  }
  if (value.adjustmentApplied === null && value.planStateBefore !== undefined) {
    issues.push(issue('planStateBefore', '无调整时不能携带计划快照'))
  }
  if (value.adjustmentApplied !== null && value.planStateBefore === undefined) {
    issues.push(issue('planStateBefore', '有调整时必须携带计划快照'))
  }
  if (value.planStateBefore !== undefined) {
    issues.push(...validatePlanState(value.planStateBefore as PlanState).issues.map((item) => ({
      path: `planStateBefore.${item.path}`,
      message: item.message,
    })))
  }
  return result(issues)
}

export function validateAchievement(value: Achievement): ValidationResult {
  const issues: ValidationIssue[] = []
  if (!isRecord(value)) return result([issue('achievement', '成就数据无效')])
  if (!Array.isArray(value.badges)) return result([issue('badges', '徽章列表无效')])
  const counters: Array<keyof Pick<
    Achievement,
    | 'recordStreak'
    | 'quotaStreak'
    | 'smokeFreeStreak'
    | 'longestRecordStreak'
    | 'longestQuotaStreak'
    | 'longestSmokeFreeStreak'
  >> = [
    'recordStreak',
    'quotaStreak',
    'smokeFreeStreak',
    'longestRecordStreak',
    'longestQuotaStreak',
    'longestSmokeFreeStreak',
  ]
  counters.forEach((field) => {
    if (!Number.isInteger(value[field]) || value[field] < 0) {
      issues.push(issue(field, '成就计数必须是非负整数'))
    }
  })
  if (!Number.isFinite(value.totalMoneySaved) || value.totalMoneySaved < 0) {
    issues.push(issue('totalMoneySaved', '累计省钱必须是有限非负数'))
  }
  if (value.lastSettledDate !== '') {
    try {
      parseLocalDate(value.lastSettledDate)
    } catch {
      issues.push(issue('lastSettledDate', '最后结算日期格式无效'))
    }
  }
  if (value.quitStartedAt !== null && (
    !/[T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value.quitStartedAt) ||
    Number.isNaN(new Date(value.quitStartedAt).getTime())
  )) {
    issues.push(issue('quitStartedAt', '戒烟开始时间戳无效'))
  }
  if (typeof value.quitStartedAtEstimated !== 'boolean') {
    issues.push(issue('quitStartedAtEstimated', '估算标记无效'))
  }
  if (value.badges.some((badge) => typeof badge !== 'string')) {
    issues.push(issue('badges', '徽章列表无效'))
  }
  return result(issues)
}

export function settlementMatchesPlanSnapshot(
  settlement: DailySettlement,
  planState: PlanState,
): boolean {
  const candidatePlans = [planState, settlement.planStateBefore].filter(
    (candidate): candidate is PlanState => candidate !== undefined,
  )
  return candidatePlans.some((candidate) => (
    validatePlanState(candidate).ok &&
    candidate.phases.some((phase) => (
      phase.id === settlement.phaseId &&
      phase.quota === settlement.quota &&
      settlement.date >= phase.startDate &&
      (phase.endDate === null || settlement.date <= phase.endDate) &&
      Math.abs(
        phase.priceSnapshot * Math.max(0, phase.baselineSnapshot - settlement.count) -
        settlement.moneySaved,
      ) < 0.001
    ))
  ))
}

function validatePhase(phase: PlanPhase, index: number): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  if (!isRecord(phase)) return [issue(`phases[${index}]`, '阶段数据无效')]
  if (typeof phase.id !== 'string' || !phase.id) issues.push(issue(`phases[${index}].id`, '阶段缺少ID'))
  if (!Number.isInteger(phase.quota) || phase.quota < 0) issues.push(issue(`phases[${index}].quota`, '配额必须是非负整数'))
  if (
    !Number.isFinite(phase.baselineSnapshot) ||
    phase.baselineSnapshot < 1 ||
    phase.baselineSnapshot > 100
  ) {
    issues.push(issue(`phases[${index}].baselineSnapshot`, '基线快照必须是1-100之间的有限数'))
  }
  if (
    !Number.isFinite(phase.priceSnapshot) ||
    phase.priceSnapshot < 0.01 ||
    phase.priceSnapshot > 1000
  ) {
    issues.push(issue(`phases[${index}].priceSnapshot`, '价格快照必须是0.01-1000之间的有限数'))
  }
  if (
    phase.origin !== 'initial' &&
    phase.origin !== 'scheduled' &&
    phase.origin !== 'extended' &&
    phase.origin !== 'slowed_down'
  ) {
    issues.push(issue(`phases[${index}].origin`, '阶段来源无效'))
  }
  if (
    phase.adjustmentApplied !== null &&
    phase.adjustmentApplied !== 'extended' &&
    phase.adjustmentApplied !== 'slowed_down'
  ) {
    issues.push(issue(`phases[${index}].adjustmentApplied`, '阶段调整类型无效'))
  }
  if (typeof phase.reason !== 'undefined' && typeof phase.reason !== 'string') {
    issues.push(issue(`phases[${index}].reason`, '阶段原因必须是文本'))
  }
  if (typeof phase.startDate !== 'string') {
    issues.push(issue(`phases[${index}].startDate`, '阶段开始日期格式无效'))
  }
  if (phase.endDate !== null && typeof phase.endDate !== 'string') {
    issues.push(issue(`phases[${index}].endDate`, '阶段结束日期格式无效'))
  }
  try {
    if (typeof phase.startDate === 'string') parseLocalDate(phase.startDate)
    if (typeof phase.endDate === 'string') parseLocalDate(phase.endDate)
  } catch {
    issues.push(issue(`phases[${index}]`, '阶段日期格式无效'))
  }
  if (
    typeof phase.endDate === 'string' &&
    typeof phase.startDate === 'string' &&
    phase.endDate < phase.startDate
  ) {
    issues.push(issue(`phases[${index}].endDate`, '阶段结束日期不能早于开始日期'))
  }
  return issues
}

export function validatePlanState(value: PlanState): ValidationResult {
  const issues: ValidationIssue[] = []
  if (!isRecord(value)) return result([issue('planState', '计划数据无效')])
  if (!Array.isArray(value.phases)) return result([issue('phases', '计划阶段必须是数组')])
  const seenIds = new Set<string>()
  let openPhases = 0
  value.phases.forEach((phase, index) => {
    issues.push(...validatePhase(phase, index))
    if (isRecord(phase) && typeof phase.id === 'string') {
      if (seenIds.has(phase.id)) issues.push(issue(`phases[${index}].id`, '阶段ID不能重复'))
      seenIds.add(phase.id)
    }
    if (isRecord(phase) && phase.endDate === null) openPhases++
    const previous = value.phases[index - 1]
    if (
      !isRecord(previous) ||
      previous.endDate === null ||
      typeof previous.endDate !== 'string' ||
      !isRecord(phase) ||
      typeof phase.startDate !== 'string'
    ) return
    let expectedStartDate: string
    try {
      expectedStartDate = addDays(previous.endDate, 1)
    } catch {
      return
    }
    if (phase.startDate !== expectedStartDate) {
      issues.push(issue(`phases[${index}].startDate`, '阶段之间不能有空洞或重叠'))
    }
  })
  if (openPhases > 1) issues.push(issue('phases', '最多只能有一个开放阶段'))
  if (
    openPhases === 1 &&
    isRecord(value.phases[value.phases.length - 1]) &&
    value.phases[value.phases.length - 1].endDate !== null
  ) {
    issues.push(issue('phases', '开放阶段必须是最后一个阶段'))
  }
  return result(issues)
}
