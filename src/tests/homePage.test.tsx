import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import type { UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { HomePage } from '../pages/HomePage'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

function renderHome(repository: AppRepository) {
  return render(
    <AppStateProvider repository={repository}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </AppStateProvider>,
  )
}

describe('home page', () => {
  let repository: AppRepository

  beforeEach(async () => {
    repository = await createRepository(`home-${crypto.randomUUID()}`)
  })

  it('shows setup guidance when no local settings exist', async () => {
    renderHome(repository)

    expect(await screen.findByRole('heading', { name: '先设置你的减量计划' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '去设置' })).toHaveAttribute('href', '/profile')
  })

  it('shows real quota and an empty history state after settings are saved', async () => {
    await updateSettingsAndPlan(repository, settings)
    renderHome(repository)

    expect(await screen.findByText('今日配额')).toBeInTheDocument()
    expect(screen.getByText('6 支')).toBeInTheDocument()
    expect(screen.getByText('还没有结算记录')).toBeInTheDocument()
    expect(screen.queryByText('连续 7 天')).not.toBeInTheDocument()
  })
})
