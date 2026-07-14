import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Achievement, PlanState, UserSettings } from '../types'
import { emptyAchievement } from '../types'
import { createRepository, type AppRepository, type TransactionScope } from '../storage/repository'
import { commitSettlement, reopenSettlement } from '../services/settlementService'
import { generateInitialPhases } from '../utils/plan'

const settings: UserSettings = {
  baselineCigarettes: 3,
  cigarettePrice: 10,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}
const planState: PlanState = { phases: generateInitialPhases(settings) }

async function seed(
  repo: AppRepository,
  achievement: Achievement = emptyAchievement,
  nextPlanState: PlanState = planState,
) {
  await repo.runReadWriteTransaction(async (tx) => {
    await tx.putSettings(settings)
    await tx.putPlanState(nextPlanState)
    await tx.putAchievement(achievement)
    await tx.putMeta({ initialized: true, version: 1 })
  })
}

describe('settlement service', () => {
  let repo: AppRepository

  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(async () => {
    repo = await createRepository(`test-${crypto.randomUUID()}`)
  })

  it('commits the record lock and settlement in one operation', async () => {
    await seed(repo)
    await repo.saveRecord({
      id: 'record-1',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result.status).toBe('committed')
    expect((await repo.getRecord('2026-07-14'))?.settled).toBe(true)
    expect(await repo.getSettlement('2026-07-14')).toBeTruthy()
  })

  it('allows settling yesterday when the app is opened today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 15, 12))
    await seed(repo)
    await repo.saveRecord({
      id: 'record-yesterday',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result.status).toBe('committed')
    expect((await repo.getRecord('2026-07-14'))?.settled).toBe(true)
  })

  it('requires earlier records to be settled before settling today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 15, 12))
    await seed(repo)
    await repo.saveRecord({
      id: 'record-yesterday',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })

    const result = await commitSettlement(repo, '2026-07-15')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Settle earlier records first',
    })
  })

  it('rejects settling an earlier date after a later date is already settled', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 15, 12))
    await seed(repo)
    expect((await commitSettlement(repo, '2026-07-15')).status).toBe('committed')

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Cannot settle an earlier date after a later date is settled',
    })
  })

  it('rejects a future settlement date', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 14, 12))
    await seed(repo)

    const result = await commitSettlement(repo, '2026-07-15')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Settlement date cannot be in the future',
    })
  })

  it('rolls back every write when a settlement transaction fails', async () => {
    await seed(repo)
    await repo.saveRecord({
      id: 'record-rollback',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })
    const runReadWriteTransaction = repo.runReadWriteTransaction.bind(repo)
    repo.runReadWriteTransaction = (callback) => runReadWriteTransaction(async (tx) => {
      const failingScope: TransactionScope = {
        ...tx,
        putAchievement: async () => {
          throw new Error('achievement write failed')
        },
      }
      return callback(failingScope)
    })

    await expect(commitSettlement(repo, '2026-07-14')).rejects.toThrow('achievement write failed')

    expect((await repo.getRecord('2026-07-14'))?.settled).toBe(false)
    expect(await repo.getSettlement('2026-07-14')).toBeUndefined()
    expect((await repo.loadAppState()).planState).toEqual(planState)
    expect((await repo.loadAppState()).achievement).toEqual(emptyAchievement)
  })

  it('creates and settles a zero-cigarette record when no record exists', async () => {
    await seed(repo)

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result.status).toBe('committed')
    expect((await repo.getRecord('2026-07-14'))?.count).toBe(0)
    expect((await repo.getRecord('2026-07-14'))?.settled).toBe(true)
  })

  it('reopens today without deleting historical plan data', async () => {
    await seed(repo)
    await repo.saveRecord({
      id: 'record-1',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })
    await commitSettlement(repo, '2026-07-14')

    const result = await reopenSettlement(repo, '2026-07-14')

    expect(result.status).toBe('reopened')
    expect((await repo.getRecord('2026-07-14'))?.settled).toBe(false)
    expect(await repo.getSettlement('2026-07-14')).toBeUndefined()
  })

  it('restores the plan snapshot when reopening a settlement that slowed the plan', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await seed(repo)

    for (const [index, date] of ['2026-07-14', '2026-07-15', '2026-07-16'].entries()) {
      vi.setSystemTime(new Date(2026, 6, 14 + index, 12))
      await repo.saveRecord({
        id: `over-${date}`,
        date,
        count: 4,
        entries: [{ time: '08:00' }, { time: '09:00' }, { time: '10:00' }, { time: '11:00' }],
        settled: false,
      })
      expect((await commitSettlement(repo, date)).status).toBe('committed')
    }

    const slowedSettlement = await repo.getSettlement('2026-07-16')
    expect(slowedSettlement?.adjustmentApplied).toBe('slowed_down')
    expect(slowedSettlement?.planStateBefore).toEqual(planState)

    const result = await reopenSettlement(repo, '2026-07-16')

    expect(result.status).toBe('reopened')
    expect((await repo.loadAppState()).planState).toEqual(planState)
    expect((await repo.getRecord('2026-07-16'))?.settled).toBe(false)
    expect(await repo.getSettlement('2026-07-16')).toBeUndefined()
  })

  it('clears the current quit timeline when reopening the only smoke-free settlement', async () => {
    const zeroPlan: PlanState = {
      phases: [{
        ...planState.phases.at(-1)!,
        id: 'zero-phase',
        quota: 0,
        startDate: '2026-07-14',
        endDate: null,
      }],
    }
    await seed(repo, emptyAchievement, zeroPlan)

    await commitSettlement(repo, '2026-07-14')
    expect((await repo.loadAppState()).achievement.quitStartedAt).not.toBeNull()

    await reopenSettlement(repo, '2026-07-14')

    const achievement = (await repo.loadAppState()).achievement
    expect(achievement.quitStartedAt).toBeNull()
    expect(achievement.quitStartedAtEstimated).toBe(false)
  })

  it('rejects settlement when stored settlement history is invalid', async () => {
    await seed(repo)
    await repo.runReadWriteTransaction(async (tx) => {
      await tx.putSettlement({
        date: '2026-07-13',
        count: 0,
        quota: 0,
        phaseId: 'missing-phase',
        metQuota: true,
        smokeFree: true,
        moneySaved: Number.NaN,
        adjustmentApplied: null,
      })
    })

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Stored settlement history is invalid',
    })
  })

  it('rejects settlement when historical settlement has no matching locked record', async () => {
    const historicalPlan: PlanState = {
      phases: [{
        ...planState.phases[0],
        id: 'history-phase',
        startDate: '2026-07-13',
        endDate: null,
      }],
    }
    await seed(repo, emptyAchievement, historicalPlan)
    await repo.runReadWriteTransaction(async (tx) => {
      await tx.putSettlement({
        date: '2026-07-13',
        count: 0,
        quota: 3,
        phaseId: 'history-phase',
        metQuota: true,
        smokeFree: true,
        moneySaved: 30,
        adjustmentApplied: null,
      })
    })

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Stored settlement history is invalid',
    })
  })

  it('does not accept an invalid existing settlement as already settled', async () => {
    await seed(repo)
    await repo.runReadWriteTransaction(async (tx) => {
      await tx.putRecord({
        id: 'locked-record',
        date: '2026-07-14',
        count: 1,
        entries: [{ time: '08:00' }],
        settled: true,
      })
      await tx.putSettlement({
        date: '2026-07-14',
        count: 1,
        quota: 3,
        phaseId: planState.phases[0].id,
        metQuota: true,
        smokeFree: false,
        moneySaved: Number.NaN,
        adjustmentApplied: null,
      })
    })

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Stored settlement is invalid',
    })
  })

  it('rejects settlement when the stored achievement snapshot is invalid', async () => {
    await seed(repo, { ...emptyAchievement, totalMoneySaved: Number.NaN })

    const result = await commitSettlement(repo, '2026-07-14')

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Stored achievement is invalid',
    })
  })

  it('rejects malformed achievement data without throwing', async () => {
    await seed(repo, {
      ...emptyAchievement,
      badges: null as unknown as string[],
    })

    await expect(commitSettlement(repo, '2026-07-14')).resolves.toEqual({
      status: 'rejected',
      reason: 'Stored achievement is invalid',
    })
  })
})
