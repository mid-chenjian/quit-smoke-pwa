import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from 'idb'
import type {
  Achievement,
  AppBackup,
  AppState,
  CravingRecord,
  DailyRecord,
  DailySettlement,
  PlanState,
  UserSettings,
} from '../types'
import { emptyAchievement } from '../types'
import { getLocalDate } from '../utils/date'

export const DB_VERSION = 1
export const STORE_NAMES = [
  'meta',
  'settings',
  'planState',
  'achievement',
  'records',
  'settlements',
  'cravings',
] as const
export type StoreName = (typeof STORE_NAMES)[number]

type SingletonValue<T = unknown> = {
  key: string
  value: T
}

export interface AppSchema extends DBSchema {
  meta: {
    key: string
    value: SingletonValue<{ initialized?: boolean; version?: number }>
  }
  settings: {
    key: string
    value: SingletonValue<UserSettings | null>
  }
  planState: {
    key: string
    value: SingletonValue<PlanState>
  }
  achievement: {
    key: string
    value: SingletonValue<Achievement>
  }
  records: {
    key: string
    value: DailyRecord
  }
  settlements: {
    key: string
    value: DailySettlement
  }
  cravings: {
    key: string
    value: CravingRecord
    indexes: {
      date: string
    }
  }
}

export function openAppDb(name = 'quit-smoke-db'): Promise<IDBPDatabase<AppSchema>> {
  return openDB(name, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('planState')) db.createObjectStore('planState', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('achievement')) db.createObjectStore('achievement', { keyPath: 'key' })
      if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'date' })
      if (!db.objectStoreNames.contains('settlements')) db.createObjectStore('settlements', { keyPath: 'date' })
      if (!db.objectStoreNames.contains('cravings')) {
        const cravings = db.createObjectStore('cravings', { keyPath: 'id' })
        cravings.createIndex('date', 'date')
      }
    },
  })
}

export function appStateFromRows(
  meta: { initialized?: boolean; version?: number } | undefined,
  settings: UserSettings | null,
  planState: PlanState,
  achievement: Achievement,
  todayRecord: DailyRecord | null,
): AppState {
  return {
    initialized: meta?.initialized === true && settings !== null,
    settings,
    planState,
    achievement,
    todayRecord,
  }
}

export function backupFromRows(
  meta: { initialized?: boolean } | undefined,
  settings: UserSettings | null,
  planState: PlanState,
  records: DailyRecord[],
  settlements: DailySettlement[],
  achievement: Achievement,
  cravingRecords: CravingRecord[],
): AppBackup {
  return {
    version: DB_VERSION,
    exportedAt: new Date().toISOString(),
    initialized: meta?.initialized === true && settings !== null,
    settings,
    planState,
    records,
    settlements,
    achievement,
    cravingRecords,
  }
}

export async function getSingleton<T>(
  tx: IDBPTransaction<AppSchema, StoreName[], 'readonly' | 'readwrite'>,
  storeName: StoreName,
  key: string,
): Promise<T | undefined> {
  const row = await tx.objectStore(storeName).get(key) as SingletonValue<T> | undefined
  return row?.value
}

export async function putSingleton<S extends 'meta' | 'settings' | 'planState' | 'achievement'>(
  tx: IDBPTransaction<AppSchema, StoreName[], 'readwrite'>,
  storeName: S,
  key: string,
  value: AppSchema[S]['value']['value'],
): Promise<void> {
  await tx.objectStore(storeName).put({ key, value } as AppSchema[S]['value'])
}

export const defaultPlanState: PlanState = { phases: [] }
export { emptyAchievement, getLocalDate }
