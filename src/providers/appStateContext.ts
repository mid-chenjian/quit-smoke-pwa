import { createContext } from 'react'
import type {
  AppBackup,
  AppState,
  CravingRecord,
  DailyRecord,
  DailySettlement,
  SettlementResult,
  UserSettings,
} from '../types'
import type { BackupInput } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'

type SettingsResult = Awaited<ReturnType<typeof updateSettingsAndPlan>>

export interface AppStateContextValue {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  state: AppState | null
  refresh: () => Promise<void>
  saveSettings: (settings: UserSettings) => Promise<SettingsResult>
  saveRecord: (record: DailyRecord) => Promise<void>
  saveCraving: (craving: CravingRecord) => Promise<void>
  listSettlements: () => Promise<DailySettlement[]>
  listRecords: (start: string, end: string) => Promise<DailyRecord[]>
  commitDate: (date: string) => Promise<SettlementResult>
  commitToday: () => Promise<SettlementResult>
  reopenToday: () => Promise<{ status: 'reopened' | 'rejected'; reason?: string }>
  exportBackup: () => Promise<AppBackup>
  importBackup: (backup: BackupInput) => Promise<void>
}

export const AppStateContext = createContext<AppStateContextValue | null>(null)
