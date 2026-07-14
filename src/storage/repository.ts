import type { IDBPDatabase, IDBPTransaction } from 'idb'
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
import {
  appStateFromRows,
  backupFromRows,
  defaultPlanState,
  getSingleton,
  openAppDb,
  putSingleton,
  STORE_NAMES,
  type AppSchema,
  type StoreName,
} from './db'
import { getLocalDate } from '../utils/date'

export interface TransactionScope {
  getAppState(): Promise<AppState>
  getRecord(date: string): Promise<DailyRecord | undefined>
  getSettlement(date: string): Promise<DailySettlement | undefined>
  listSettlements(): Promise<DailySettlement[]>
  listRecords(start: string, end: string): Promise<DailyRecord[]>
  putRecord(record: DailyRecord): Promise<void>
  putSettlement(settlement: DailySettlement): Promise<void>
  deleteSettlement(date: string): Promise<void>
  putSettings(settings: UserSettings | null): Promise<void>
  putPlanState(planState: PlanState): Promise<void>
  putAchievement(achievement: Achievement): Promise<void>
  putCraving(craving: CravingRecord): Promise<void>
  putMeta(meta: { initialized: boolean; version: number }): Promise<void>
  clearBusinessStores(): Promise<void>
  bulkPutBackup(backup: AppBackup): Promise<void>
}

export interface AppRepository {
  loadAppState(): Promise<AppState>
  saveRecord(record: DailyRecord): Promise<void>
  getRecord(date: string): Promise<DailyRecord | undefined>
  getSettlement(date: string): Promise<DailySettlement | undefined>
  listSettlements(): Promise<DailySettlement[]>
  listRecords(start: string, end: string): Promise<DailyRecord[]>
  listCravings(): Promise<CravingRecord[]>
  saveCraving(craving: CravingRecord): Promise<void>
  runReadWriteTransaction<T>(callback: (tx: TransactionScope) => Promise<T>): Promise<T>
  exportBackup(): Promise<AppBackup>
}

export type BackupInput = AppBackup

function createScope(tx: IDBPTransaction<AppSchema, StoreName[], 'readwrite'>): TransactionScope {
  const getCurrentState = async (): Promise<AppState> => {
    const [meta, settings, planState, achievement, todayRecord] = await Promise.all([
      getSingleton<{ initialized?: boolean; version?: number }>(tx, 'meta', 'app'),
      getSingleton<UserSettings | null>(tx, 'settings', 'current'),
      getSingleton<PlanState>(tx, 'planState', 'current'),
      getSingleton<Achievement>(tx, 'achievement', 'current'),
      tx.objectStore('records').get(getLocalDate()) as Promise<DailyRecord | undefined>,
    ])
    return appStateFromRows(
      meta,
      settings ?? null,
      planState ?? defaultPlanState,
      achievement ?? emptyAchievement,
      todayRecord ?? null,
    )
  }

  return {
    getAppState: getCurrentState,
    getRecord: (date) => tx.objectStore('records').get(date) as Promise<DailyRecord | undefined>,
    getSettlement: (date) => tx.objectStore('settlements').get(date) as Promise<DailySettlement | undefined>,
    listSettlements: () => tx.objectStore('settlements').getAll() as Promise<DailySettlement[]>,
    listRecords: async (start, end) => (await tx.objectStore('records').getAll() as DailyRecord[])
      .filter((record) => record.date >= start && record.date <= end),
    putRecord: async (record) => { await tx.objectStore('records').put(record) },
    putSettlement: async (settlement) => { await tx.objectStore('settlements').put(settlement) },
    deleteSettlement: async (date) => { await tx.objectStore('settlements').delete(date) },
    putSettings: async (settings) => { await putSingleton(tx, 'settings', 'current', settings) },
    putPlanState: async (planState) => { await putSingleton(tx, 'planState', 'current', planState) },
    putAchievement: async (achievement) => { await putSingleton(tx, 'achievement', 'current', achievement) },
    putCraving: async (craving) => { await tx.objectStore('cravings').put(craving) },
    putMeta: async (meta) => { await putSingleton(tx, 'meta', 'app', meta) },
    clearBusinessStores: async () => {
      await Promise.all(STORE_NAMES.map((storeName) => tx.objectStore(storeName).clear()))
    },
    bulkPutBackup: async (backup) => {
      await putSingleton(tx, 'settings', 'current', backup.settings)
      await putSingleton(tx, 'planState', 'current', backup.planState)
      await putSingleton(tx, 'achievement', 'current', backup.achievement)
      await putSingleton(tx, 'meta', 'app', { initialized: backup.initialized, version: backup.version })
      await Promise.all([
        ...backup.records.map((record) => tx.objectStore('records').put(record)),
        ...backup.settlements.map((settlement) => tx.objectStore('settlements').put(settlement)),
        ...backup.cravingRecords.map((craving) => tx.objectStore('cravings').put(craving)),
      ])
    },
  }
}

export async function createRepository(name?: string): Promise<AppRepository> {
  const db: IDBPDatabase<AppSchema> = await openAppDb(name)

  const runReadWriteTransaction = async <T>(
    callback: (tx: TransactionScope) => Promise<T>,
  ): Promise<T> => {
    const transaction = db.transaction([...STORE_NAMES], 'readwrite')
    const transactionDone = transaction.done
    try {
      const result = await callback(createScope(transaction))
      await transactionDone
      return result
    } catch (error) {
      try { transaction.abort() } catch { /* transaction may already be closed */ }
      await transactionDone.catch(() => undefined)
      throw error
    }
  }

  const loadAppState = async (): Promise<AppState> => {
    const transaction = db.transaction([...STORE_NAMES], 'readonly')
    const [meta, settings, planState, achievement, todayRecord] = await Promise.all([
      getSingleton<{ initialized?: boolean; version?: number }>(transaction, 'meta', 'app'),
      getSingleton<UserSettings | null>(transaction, 'settings', 'current'),
      getSingleton<PlanState>(transaction, 'planState', 'current'),
      getSingleton<Achievement>(transaction, 'achievement', 'current'),
      transaction.objectStore('records').get(getLocalDate()) as Promise<DailyRecord | undefined>,
    ])
    await transaction.done
    return appStateFromRows(meta, settings ?? null, planState ?? defaultPlanState, achievement ?? emptyAchievement, todayRecord ?? null)
  }

  return {
    loadAppState,
    saveRecord: (record) => runReadWriteTransaction((tx) => tx.putRecord(record)),
    getRecord: (date) => db.get('records', date),
    getSettlement: (date) => db.get('settlements', date),
    listSettlements: () => db.getAll('settlements'),
    listRecords: async (start, end) => (await db.getAll('records')).filter((record) => record.date >= start && record.date <= end),
    listCravings: () => db.getAll('cravings'),
    saveCraving: (craving) => runReadWriteTransaction((tx) => tx.putCraving(craving)),
    runReadWriteTransaction,
    exportBackup: async () => {
      const transaction = db.transaction([...STORE_NAMES], 'readonly')
      const [meta, settings, planState, records, settlements, achievement, cravingRecords] = await Promise.all([
        getSingleton<{ initialized?: boolean }>(transaction, 'meta', 'app'),
        getSingleton<UserSettings | null>(transaction, 'settings', 'current'),
        getSingleton<PlanState>(transaction, 'planState', 'current'),
        transaction.objectStore('records').getAll() as Promise<DailyRecord[]>,
        transaction.objectStore('settlements').getAll() as Promise<DailySettlement[]>,
        getSingleton<Achievement>(transaction, 'achievement', 'current'),
        transaction.objectStore('cravings').getAll() as Promise<CravingRecord[]>,
      ])
      await transaction.done
      return backupFromRows(
        meta,
        settings ?? null,
        planState ?? defaultPlanState,
        records,
        settlements,
        achievement ?? emptyAchievement,
        cravingRecords,
      )
    },
  }
}
