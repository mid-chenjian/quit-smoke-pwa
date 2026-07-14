import { beforeEach, describe, expect, it } from 'vitest'
import type { AppRepository, BackupInput } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { exportBackup, importBackup } from '../services/backupService'
import { commitSettlement } from '../services/settlementService'
import type { UserSettings } from '../types'
import { updateSettingsAndPlan } from '../services/settingsService'

const settings: UserSettings = {
  baselineCigarettes: 3,
  cigarettePrice: 10,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

describe('backup service', () => {
  let repo: AppRepository

  beforeEach(async () => {
    repo = await createRepository(`backup-${crypto.randomUUID()}`)
  })

  it('rejects malformed backups before replacing current data', async () => {
    await updateSettingsAndPlan(repo, settings)
    const before = await repo.loadAppState()
    const malformed = { version: 1, initialized: true, settings: null } as unknown as BackupInput

    await expect(importBackup(repo, malformed)).rejects.toThrow()
    expect((await repo.loadAppState()).settings).toEqual(before.settings)
  })

  it('exports and imports a valid initialized backup', async () => {
    await updateSettingsAndPlan(repo, settings)
    const backup = await exportBackup(repo)
    const other = await createRepository(`backup-target-${crypto.randomUUID()}`)

    await importBackup(other, backup)

    expect((await other.loadAppState()).settings).toEqual(settings)
    expect((await other.loadAppState()).initialized).toBe(true)
  })

  it('recalculates timeline and totals from settlements while preserving historical badges', async () => {
    await updateSettingsAndPlan(repo, settings)
    const backup = await exportBackup(repo)
    backup.achievement = {
      ...backup.achievement,
      totalMoneySaved: 999,
      quitStartedAt: '2026-07-14T00:00:00+08:00',
      quitStartedAtEstimated: true,
      badges: ['quit_success'],
    }
    const other = await createRepository(`backup-recalc-${crypto.randomUUID()}`)

    await importBackup(other, backup)

    const achievement = (await other.loadAppState()).achievement
    expect(achievement.totalMoneySaved).toBe(0)
    expect(achievement.quitStartedAt).toBeNull()
    expect(achievement.quitStartedAtEstimated).toBe(false)
    expect(achievement.badges).toContain('quit_success')
  })

  it('rejects non-finite plan snapshots before replacing current data', async () => {
    await updateSettingsAndPlan(repo, settings)
    const backup = await exportBackup(repo)
    backup.planState.phases[0] = {
      ...backup.planState.phases[0],
      baselineSnapshot: Number.NaN,
    }

    await expect(importBackup(repo, backup)).rejects.toThrow()
    expect((await repo.loadAppState()).settings).toEqual(settings)
  })

  it('rejects a settlement whose quota does not match its referenced phase', async () => {
    await updateSettingsAndPlan(repo, settings)
    await repo.saveRecord({
      id: 'record-1',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })
    await commitSettlement(repo, '2026-07-14')
    const backup = await exportBackup(repo)
    backup.settlements[0] = {
      ...backup.settlements[0],
      quota: backup.settlements[0].quota + 1,
    }

    await expect(importBackup(repo, backup)).rejects.toThrow()
  })

  it('rejects a settlement whose saved money does not match its phase snapshot', async () => {
    await updateSettingsAndPlan(repo, settings)
    await repo.saveRecord({
      id: 'record-2',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '08:00' }],
      settled: false,
    })
    await commitSettlement(repo, '2026-07-14')
    const backup = await exportBackup(repo)
    backup.settlements[0] = {
      ...backup.settlements[0],
      moneySaved: 999,
    }

    await expect(importBackup(repo, backup)).rejects.toThrow()
  })

  it('rejects an initialized backup without a usable plan', async () => {
    await updateSettingsAndPlan(repo, settings)
    const backup = await exportBackup(repo)
    backup.planState = { phases: [] }

    await expect(importBackup(repo, backup)).rejects.toThrow()
  })
})
