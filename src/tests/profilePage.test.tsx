import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import type { UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { ProfilePage } from '../pages/ProfilePage'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

describe('profile page', () => {
  let repository: AppRepository

  afterEach(() => {
    cleanup()
  })

  beforeEach(async () => {
    repository = await createRepository(`profile-${crypto.randomUUID()}`)
    await updateSettingsAndPlan(repository, settings)
  })

  it('exposes local backup actions alongside settings', async () => {
    render(
      <AppStateProvider repository={repository}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    expect(await screen.findByRole('button', { name: '导出数据' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '导入数据' })).toBeInTheDocument()
  })

  it('defaults the cigarette price to 2 yuan for a new plan', async () => {
    const newRepository = await createRepository(`profile-new-${crypto.randomUUID()}`)

    render(
      <AppStateProvider repository={newRepository}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    expect(await screen.findAllByRole('spinbutton')).toHaveLength(3)
    expect(screen.getAllByRole('spinbutton')[1]).toHaveValue(2)
  })
})
