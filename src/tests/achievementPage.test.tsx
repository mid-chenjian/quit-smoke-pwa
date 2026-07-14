import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import { emptyAchievement, type UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { AchievementPage } from '../pages/AchievementPage'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

describe('achievement page', () => {
  let repository: AppRepository

  afterEach(() => {
    cleanup()
  })

  beforeEach(async () => {
    repository = await createRepository(`achievement-page-${crypto.randomUUID()}`)
    await updateSettingsAndPlan(repository, settings)
  })

  it('shows current and longest streaks, savings, and badge details', async () => {
    await repository.runReadWriteTransaction((tx) => tx.putAchievement({
      ...emptyAchievement,
      recordStreak: 4,
      quotaStreak: 3,
      smokeFreeStreak: 2,
      longestRecordStreak: 8,
      longestQuotaStreak: 6,
      longestSmokeFreeStreak: 5,
      totalMoneySaved: 108.5,
      badges: ['day_7', 'save_100'],
    }))

    render(
      <AppStateProvider repository={repository}>
        <MemoryRouter>
          <AchievementPage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    expect(await screen.findByText('连续记录')).toBeInTheDocument()
    expect(screen.getByText('4 天')).toBeInTheDocument()
    expect(screen.getByText('连续达标')).toBeInTheDocument()
    expect(screen.getByText('3 天')).toBeInTheDocument()
    expect(screen.getByText('连续无烟')).toBeInTheDocument()
    expect(screen.getByText('2 天')).toBeInTheDocument()
    expect(screen.getByText('最长记录')).toBeInTheDocument()
    expect(screen.getByText('8 天')).toBeInTheDocument()
    expect(screen.getByText('¥108.50')).toBeInTheDocument()
    expect(screen.getByText('一周达成')).toBeInTheDocument()
    expect(screen.getByText('首次省100元')).toBeInTheDocument()
  })
})
