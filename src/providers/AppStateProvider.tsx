import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react'
import { getLocalDate } from '../utils/date'
import type {
  AppState,
  CravingRecord,
  DailyRecord,
  DailySettlement,
  UserSettings,
} from '../types'
import {
  createRepository,
  type BackupInput,
  type AppRepository,
} from '../storage/repository'
import {
  commitSettlement,
  reopenSettlement,
} from '../services/settlementService'
import { updateSettingsAndPlan } from '../services/settingsService'
import {
  exportBackup as exportBackupService,
  importBackup as importBackupService,
} from '../services/backupService'
import { AppStateContext, type AppStateContextValue } from './appStateContext'

export function AppStateProvider({
  children,
  repository,
}: PropsWithChildren<{ repository?: AppRepository }>) {
  const repositoryPromise = useRef<Promise<AppRepository> | null>(null)
  if (!repositoryPromise.current) {
    repositoryPromise.current = repository
      ? Promise.resolve(repository)
      : createRepository()
  }

  const [status, setStatus] = useState<AppStateContextValue['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const [state, setState] = useState<AppState | null>(null)
  const currentDate = useRef(getLocalDate())

  const refresh = useCallback(async () => {
    try {
      setError(null)
      const activeRepository = await repositoryPromise.current!
      const nextState = await activeRepository.loadAppState()
      setState(nextState)
      setStatus('ready')
    } catch (cause) {
      setStatus('error')
      setError(cause instanceof Error ? cause.message : '本地数据加载失败')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const refreshOnDateChange = () => {
      const nextDate = getLocalDate()
      if (nextDate !== currentDate.current) {
        currentDate.current = nextDate
        void refresh()
      }
    }

    window.addEventListener('focus', refreshOnDateChange)
    document.addEventListener('visibilitychange', refreshOnDateChange)
    const intervalId = window.setInterval(refreshOnDateChange, 30_000)
    return () => {
      window.removeEventListener('focus', refreshOnDateChange)
      document.removeEventListener('visibilitychange', refreshOnDateChange)
      window.clearInterval(intervalId)
    }
  }, [refresh])

  const saveSettings = useCallback(async (nextSettings: UserSettings) => {
    const activeRepository = await repositoryPromise.current!
    const result = await updateSettingsAndPlan(activeRepository, nextSettings)
    await refresh()
    return result
  }, [refresh])

  const saveRecord = useCallback(async (record: DailyRecord) => {
    const activeRepository = await repositoryPromise.current!
    await activeRepository.saveRecord(record)
    await refresh()
  }, [refresh])

  const saveCraving = useCallback(async (craving: CravingRecord) => {
    const activeRepository = await repositoryPromise.current!
    await activeRepository.saveCraving(craving)
  }, [])

  const listSettlements = useCallback(async (): Promise<DailySettlement[]> => {
    const activeRepository = await repositoryPromise.current!
    return activeRepository.listSettlements()
  }, [])

  const listRecords = useCallback(async (start: string, end: string): Promise<DailyRecord[]> => {
    const activeRepository = await repositoryPromise.current!
    return activeRepository.listRecords(start, end)
  }, [])

  const commitDate = useCallback(async (date: string) => {
    const activeRepository = await repositoryPromise.current!
    const result = await commitSettlement(activeRepository, date)
    await refresh()
    return result
  }, [refresh])

  const commitToday = useCallback(async () => {
    return commitDate(getLocalDate())
  }, [commitDate])

  const reopenToday = useCallback(async () => {
    const activeRepository = await repositoryPromise.current!
    const result = await reopenSettlement(activeRepository, getLocalDate())
    await refresh()
    return result
  }, [refresh])

  const exportBackup = useCallback(async () => {
    const activeRepository = await repositoryPromise.current!
    return exportBackupService(activeRepository)
  }, [])

  const importBackup = useCallback(async (backup: BackupInput) => {
    const activeRepository = await repositoryPromise.current!
    await importBackupService(activeRepository, backup)
    await refresh()
  }, [refresh])

  const value = useMemo<AppStateContextValue>(() => ({
    status,
    error,
    state,
    refresh,
    saveSettings,
    saveRecord,
    saveCraving,
    listSettlements,
    listRecords,
    commitDate,
    commitToday,
    reopenToday,
    exportBackup,
    importBackup,
  }), [commitDate, commitToday, error, exportBackup, importBackup, listRecords, listSettlements, refresh, reopenToday, saveCraving, saveRecord, saveSettings, state, status])

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  )
}
