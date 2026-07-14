import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import type { UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { CopingPage } from '../pages/CopingPage'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

describe('coping page', () => {
  let repository: AppRepository

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  beforeEach(async () => {
    repository = await createRepository(`coping-${crypto.randomUUID()}`)
    await updateSettingsAndPlan(repository, settings)
  })

  it('ends after one 2-3-4 breathing round', () => {
    vi.useFakeTimers()

    render(
      <AppStateProvider repository={repository}>
        <MemoryRouter>
          <CopingPage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '开始练习' }))
    expect(screen.getByText('吸气')).toBeInTheDocument()
    expect(screen.getByText('2 秒')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(2_000)
    })
    expect(screen.getByText('屏气')).toBeInTheDocument()
    expect(screen.getByText('3 秒')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(3_000)
    })
    expect(screen.getByText('呼气')).toBeInTheDocument()
    expect(screen.getByText('4 秒')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(4_000)
    })
    expect(screen.getByText('完成')).toBeInTheDocument()
    expect(screen.getByText('本轮结束')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '再来一次' })).toBeInTheDocument()
  })

  it('starts a new round from inhale after completion', () => {
    vi.useFakeTimers()

    render(
      <AppStateProvider repository={repository}>
        <MemoryRouter>
          <CopingPage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '开始练习' }))
    act(() => {
      vi.advanceTimersByTime(9_000)
    })
    fireEvent.click(screen.getByRole('button', { name: '再来一次' }))

    expect(screen.getByText('吸气')).toBeInTheDocument()
    expect(screen.getByText('2 秒')).toBeInTheDocument()
  })

  it('pauses the breathing countdown', () => {
    vi.useFakeTimers()

    render(
      <AppStateProvider repository={repository}>
        <MemoryRouter>
          <CopingPage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '开始练习' }))
    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(screen.getByText('1 秒')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '暂停练习' }))
    act(() => {
      vi.advanceTimersByTime(3_000)
    })

    fireEvent.click(screen.getByRole('button', { name: '开始练习' }))
    expect(screen.getByText('吸气')).toBeInTheDocument()
    expect(screen.getByText('1 秒')).toBeInTheDocument()
  })

  it('persists a craving intensity and coping result locally', async () => {
    render(
      <AppStateProvider repository={repository}>
        <MemoryRouter>
          <CopingPage />
        </MemoryRouter>
      </AppStateProvider>,
    )

    const intensity = await screen.findByRole('slider', { name: '烟瘾强度' })
    fireEvent.change(intensity, { target: { value: '8' } })
    fireEvent.click(screen.getByRole('checkbox', { name: '我已经挺过去了' }))
    fireEvent.click(screen.getByRole('button', { name: '保存这次应对' }))

    expect(await screen.findByText('已保存这次烟瘾记录')).toBeInTheDocument()
    const cravings = await repository.listCravings()
    expect(cravings).toHaveLength(1)
    expect(cravings[0]).toMatchObject({
      intensity: 8,
      copingMethod: '深呼吸',
      resolved: true,
    })
  })
})
