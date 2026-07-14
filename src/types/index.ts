export type AdjustmentType = 'extended' | 'slowed_down'
export type PlanOrigin = 'initial' | 'scheduled' | 'extended' | 'slowed_down'

export interface UserSettings {
  baselineCigarettes: number
  cigarettePrice: number
  reductionInterval: number
  quitStartDate: string
}

export interface DailyRecord {
  id: string
  date: string
  count: number
  entries: Array<{ time: string; note?: string }>
  settled: boolean
}

export interface PlanPhase {
  id: string
  quota: number
  startDate: string
  endDate: string | null
  origin: PlanOrigin
  reason?: string
  baselineSnapshot: number
  priceSnapshot: number
  adjustmentApplied: AdjustmentType | null
}

export interface PlanState {
  phases: PlanPhase[]
}

export interface DailySettlement {
  date: string
  count: number
  quota: number
  phaseId: string
  metQuota: boolean
  smokeFree: boolean
  moneySaved: number
  adjustmentApplied: AdjustmentType | null
  planStateBefore?: PlanState
}

export interface Achievement {
  recordStreak: number
  quotaStreak: number
  smokeFreeStreak: number
  longestRecordStreak: number
  longestQuotaStreak: number
  longestSmokeFreeStreak: number
  totalMoneySaved: number
  lastSettledDate: string
  quitStartedAt: string | null
  quitStartedAtEstimated: boolean
  badges: string[]
}

export interface CravingRecord {
  id: string
  date: string
  time: string
  intensity: number
  copingMethod: string
  resolved: boolean
}

export interface AppState {
  initialized: boolean
  settings: UserSettings | null
  planState: PlanState
  achievement: Achievement
  todayRecord: DailyRecord | null
}

export interface AppBackup {
  version: number
  exportedAt: string
  initialized: boolean
  settings: UserSettings | null
  planState: PlanState
  records: DailyRecord[]
  settlements: DailySettlement[]
  achievement: Achievement
  cravingRecords: CravingRecord[]
}

export interface ValidationIssue {
  path: string
  message: string
}

export interface ValidationResult {
  ok: boolean
  issues: ValidationIssue[]
}

export type SettlementResult =
  | { status: 'committed'; advice: string | null; state: AppState }
  | { status: 'already-settled'; settlement: DailySettlement }
  | { status: 'rejected'; reason: string }

export const emptyAchievement: Achievement = {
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
