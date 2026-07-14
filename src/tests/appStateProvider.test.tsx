import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRepository, type AppRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import type { UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { useAppState } from '../hooks/useAppState'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

function TodayRecord() {
  const { state } = useAppState()
  return <output>{state?.todayRecord?.date ?? 'none'}</output>
}

describe('app state provider', () => {
  let repository: AppRepository

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  beforeEach(async () => {
    repository = await createRepository(`provider-${crypto.randomUUID()}`)
    await updateSettingsAndPlan(repository, settings)
    await repository.saveRecord({
      id: 'record-14',
      date: '2026-07-14',
      count: 1,
      entries: [{ time: '23:00' }],
      settled: false,
    })
    await repository.saveRecord({
      id: 'record-15',
      date: '2026-07-15',
      count: 0,
      entries: [],
      settled: false,
    })
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(2026, 6, 14, 23, 59))
  })

  it('refreshes the current day while the app remains open across midnight', async () => {
    render(
      <AppStateProvider repository={repository}>
        <TodayRecord />
      </AppStateProvider>,
    )

    expect(await screen.findByText('2026-07-14')).toBeInTheDocument()

    vi.setSystemTime(new Date(2026, 6, 15, 0, 1))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })

    expect(await screen.findByText('2026-07-15')).toBeInTheDocument()
  })
})
