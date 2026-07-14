import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { AppRepository } from '../storage/repository'
import { createRepository } from '../storage/repository'
import { updateSettingsAndPlan } from '../services/settingsService'
import { commitSettlement } from '../services/settlementService'
import type { UserSettings } from '../types'
import { AppStateProvider } from '../providers/AppStateProvider'
import { RecordPage } from '../pages/RecordPage'
import { addDays, getLocalDate } from '../utils/date'

const settings: UserSettings = {
  baselineCigarettes: 6,
  cigarettePrice: 12,
  reductionInterval: 3,
  quitStartDate: '2026-07-14',
}

function renderRecord(repository: AppRepository) {
  return render(
    <AppStateProvider repository={repository}>
      <MemoryRouter>
        <RecordPage />
      </MemoryRouter>
    </AppStateProvider>,
  )
}

describe('record page', () => {
  let repository: AppRepository

  afterEach(() => {
    cleanup()
  })

  beforeEach(async () => {
    repository = await createRepository(`record-page-${crypto.randomUUID()}`)
    await updateSettingsAndPlan(repository, settings)
    await repository.saveRecord({
      id: crypto.randomUUID(),
      date: getLocalDate(),
      count: 0,
      entries: [],
      settled: false,
    })
  })

  it('shows a retry state when local data cannot be loaded', async () => {
    repository.loadAppState = async () => {
      throw new Error('database unavailable')
    }

    renderRecord(repository)

    expect(await screen.findByRole('heading', { name: '本地数据暂时打不开' })).toBeInTheDocument()
    expect(screen.getByText('database unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '重新加载' })).toBeInTheDocument()
  })

  it('does not create a record before a future plan starts', async () => {
    const futureRepository = await createRepository(`record-future-${crypto.randomUUID()}`)
    const futureStartDate = addDays(getLocalDate(), 1)
    await updateSettingsAndPlan(futureRepository, {
      ...settings,
      quitStartDate: futureStartDate,
    })

    renderRecord(futureRepository)

    expect(await screen.findByRole('heading', { name: '计划还没开始' })).toBeInTheDocument()
    expect(screen.getByText(`你的计划将从 ${futureStartDate} 开始。`)).toBeInTheDocument()
    expect(await futureRepository.getRecord(getLocalDate())).toBeUndefined()
  })

  it('prevents rapid duplicate record writes', async () => {
    const saveRecord = repository.saveRecord.bind(repository)
    let saveCalls = 0
    repository.saveRecord = async (record) => {
      saveCalls += 1
      await new Promise((resolve) => setTimeout(resolve, 20))
      await saveRecord(record)
    }

    renderRecord(repository)

    const addButton = await screen.findByRole('button', { name: '记一支烟' })
    fireEvent.click(addButton)
    const saveButton = await screen.findByRole('button', { name: '保存这支烟' })
    fireEvent.click(saveButton)
    fireEvent.click(saveButton)

    await waitFor(() => expect(saveCalls).toBe(1))
    await waitFor(async () => {
      expect((await repository.getRecord(getLocalDate()))?.count).toBe(1)
    })
  })

  it('shows a visible error when saving a record fails', async () => {
    repository.saveRecord = async () => {
      throw new Error('write failed')
    }

    renderRecord(repository)

    fireEvent.click(await screen.findByRole('button', { name: '记一支烟' }))
    fireEvent.click(await screen.findByRole('button', { name: '保存这支烟' }))

    expect(await screen.findByRole('status')).toHaveTextContent('记录失败：write failed')
  })

  it('saves a manually selected smoking time and note from the entry modal', async () => {
    renderRecord(repository)

    fireEvent.click(await screen.findByRole('button', { name: '记一支烟' }))
    expect(await screen.findByRole('dialog', { name: '记录一支烟' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('吸烟时间'), { target: { value: '08:15' } })
    fireEvent.change(screen.getByLabelText('备注（可选）'), { target: { value: '饭后' } })
    fireEvent.click(screen.getByRole('button', { name: '保存这支烟' }))

    await waitFor(async () => {
      expect((await repository.getRecord(getLocalDate()))?.entries).toEqual([
        { time: '08:15', note: '饭后' },
      ])
    })
    expect(screen.queryByRole('dialog', { name: '记录一支烟' })).not.toBeInTheDocument()
  })

  it('lists and settles an earlier unsettled record on the next day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 6, 15, 12))

    renderRecord(repository)

    expect(await screen.findByRole('heading', { name: '还有未结算记录' })).toBeInTheDocument()
    expect(screen.getByText('2026-07-14')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '请先结算历史记录' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '结算 2026-07-14' }))

    expect(await screen.findByRole('status')).toHaveTextContent('2026-07-14 已结算')
    expect((await repository.getRecord('2026-07-14'))?.settled).toBe(true)
  })

  it('shows a trend view from persisted settlements', async () => {
    await commitSettlement(repository, getLocalDate())

    renderRecord(repository)

    expect(await screen.findByRole('heading', { name: '记录趋势' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '近 7 天' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '近 30 天' })).toHaveAttribute('aria-pressed', 'false')
    expect(await screen.findByText(getLocalDate())).toBeInTheDocument()
  })
})
