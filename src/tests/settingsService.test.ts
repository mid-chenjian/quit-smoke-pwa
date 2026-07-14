import { beforeEach, describe, expect, it } from 'vitest'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import { commitSettlement } from '../services/settlementService'
import type { UserSettings } from '../types'

const settings: UserSettings = {
  baselineCigarettes: 3,
  cigarettePrice: 10,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

describe('settings service', () => {
  let repo: AppRepository

  beforeEach(async () => {
    repo = await createRepository(`settings-${crypto.randomUUID()}`)
  })

  it('initializes the plan and app state atomically', async () => {
    const result = await updateSettingsAndPlan(repo, settings)
    const state = await repo.loadAppState()

    expect(result.status).toBe('updated')
    expect(state.initialized).toBe(true)
    expect(state.settings).toEqual(settings)
    expect(state.planState.phases.at(-1)?.quota).toBe(0)
  })

  it('rejects changing settings while today is settled', async () => {
    await updateSettingsAndPlan(repo, settings)
    await commitSettlement(repo, '2026-07-14')

    const result = await updateSettingsAndPlan(repo, { ...settings, cigarettePrice: 20 })

    expect(result.status).toBe('rejected')
    expect((await repo.loadAppState()).settings?.cigarettePrice).toBe(10)
  })

  it('rejects changing settings when today is locked without a settlement', async () => {
    await updateSettingsAndPlan(repo, settings)
    await repo.saveRecord({
      id: 'locked-without-settlement',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: true,
    })

    const result = await updateSettingsAndPlan(repo, { ...settings, cigarettePrice: 20 })

    expect(result).toEqual({
      status: 'rejected',
      reason: 'Today record is locked but settlement is missing',
    })
    expect((await repo.loadAppState()).settings?.cigarettePrice).toBe(10)
  })

  it('clears leftover business records when initializing an uninitialized store', async () => {
    await repo.saveRecord({
      id: 'legacy-record',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: true,
    })
    await repo.runReadWriteTransaction(async (tx) => {
      await tx.putSettlement({
        date: '2026-07-14',
        count: 1,
        quota: 3,
        phaseId: 'legacy-phase',
        metQuota: true,
        smokeFree: false,
        moneySaved: 0,
        adjustmentApplied: null,
      })
    })

    await updateSettingsAndPlan(repo, settings)

    expect(await repo.getRecord('2026-07-14')).toBeUndefined()
    expect(await repo.listSettlements()).toHaveLength(0)
  })
})
