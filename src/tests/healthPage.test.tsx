import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import { emptyAchievement, type UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { HealthPage } from '../pages/HealthPage'
import { toLocalTimestamp } from '../utils/date'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

function renderHealth(repository: AppRepository) {
  return render(
    <AppStateProvider repository={repository}>
      <MemoryRouter>
        <HealthPage />
      </MemoryRouter>
    </AppStateProvider>,
  )
}

describe('health page', () => {
  let repository: AppRepository

  afterEach(() => {
    cleanup()
  })

  beforeEach(async () => {
    repository = await createRepository(`health-${crypto.randomUUID()}`)
    await updateSettingsAndPlan(repository, settings)
  })

  it('shows a milestone preview before complete cessation', async () => {
    renderHealth(repository)

    expect(await screen.findByText('减量也是进展')).toBeInTheDocument()
    expect(screen.getByText('健康里程碑')).toBeInTheDocument()
    expect(screen.getByText('完成戒烟后，里程碑会按时间推进。')).toBeInTheDocument()
    expect(screen.getAllByText('戒烟后开始').length).toBeGreaterThan(0)
  })

  it('shows sourced milestone states after complete cessation starts', async () => {
    await repository.runReadWriteTransaction((tx) => tx.putAchievement({
      ...emptyAchievement,
      quitStartedAt: toLocalTimestamp(new Date(Date.now() - 13 * 60 * 60 * 1000)),
      quitStartedAtEstimated: true,
    }))

    renderHealth(repository)

    expect(await screen.findByText('健康里程碑')).toBeInTheDocument()
    expect(screen.getByText('已从你的估算起点经过约 13 小时。')).toBeInTheDocument()
    expect(screen.getByText('一氧化碳水平恢复到正常范围')).toBeInTheDocument()
    expect(screen.getByText('2–12 周')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '查看来源' })).toHaveLength(5)
    expect(screen.getByText(/健康信息为一般性资料/)).toBeInTheDocument()
  })
})
