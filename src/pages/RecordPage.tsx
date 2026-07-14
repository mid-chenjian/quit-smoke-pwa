import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppState } from '../hooks/useAppState'
import { addDays, getLocalDate } from '../utils/date'
import { getQuotaForDate } from '../utils/plan'
import type { DailyRecord } from '../types'

type TrendRange = 7 | 30

function getCurrentTime(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function RecordPage() {
  const {
    state,
    status,
    error,
    refresh,
    saveRecord,
    listSettlements,
    listRecords,
    commitDate,
    commitToday,
    reopenToday,
  } = useAppState()
  const [entryModalOpen, setEntryModalOpen] = useState(false)
  const [entryTime, setEntryTime] = useState(getCurrentTime)
  const [entryNote, setEntryNote] = useState('')
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [isMutating, setIsMutating] = useState(false)
  const [trendRange, setTrendRange] = useState<TrendRange>(7)
  const [settlements, setSettlements] = useState<Awaited<ReturnType<typeof listSettlements>>>([])
  const [trendStatus, setTrendStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [unsettledRecords, setUnsettledRecords] = useState<DailyRecord[]>([])
  const [unsettledStatus, setUnsettledStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const today = getLocalDate()

  useEffect(() => {
    if (status !== 'ready' || !state?.initialized || state.todayRecord) return
    if (!getQuotaForDate(state.planState.phases, today).phaseId) return
    void saveRecord({
      id: crypto.randomUUID(),
      date: today,
      count: 0,
      entries: [],
      settled: false,
    }).catch((cause) => {
      setActionError(cause instanceof Error ? `记录失败：${cause.message}` : '记录失败，请稍后重试')
    })
  }, [saveRecord, state, status, today])

  useEffect(() => {
    if (status !== 'ready' || !state?.initialized) {
      setSettlements([])
      setTrendStatus('ready')
      return
    }

    let active = true
    setTrendStatus('loading')
    void listSettlements()
      .then((nextSettlements) => {
        if (!active) return
        setSettlements(nextSettlements)
        setTrendStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setTrendStatus('error')
      })

    return () => {
      active = false
    }
  }, [listSettlements, state?.initialized, status, today])

  useEffect(() => {
    const planStartDate = state?.settings?.quitStartDate
    const endDate = addDays(today, -1)
    if (status !== 'ready' || !state?.initialized || !planStartDate || planStartDate > endDate) {
      setUnsettledRecords([])
      setUnsettledStatus('ready')
      return
    }

    let active = true
    setUnsettledStatus('loading')
    void listRecords(planStartDate, endDate)
      .then((records) => {
        if (!active) return
        setUnsettledRecords(records
          .filter((item) => !item.settled)
          .sort((left, right) => left.date.localeCompare(right.date)))
        setUnsettledStatus('ready')
      })
      .catch(() => {
        if (!active) return
        setUnsettledStatus('error')
      })

    return () => {
      active = false
    }
  }, [listRecords, state?.initialized, state?.settings?.quitStartDate, status, today])

  const record = state?.todayRecord
  const hasUnsettledHistory = unsettledRecords.length > 0
  const quotaForToday = useMemo(
    () => state ? getQuotaForDate(state.planState.phases, today) : { quota: 0, phaseId: '' },
    [state, today],
  )
  const quota = quotaForToday.quota
  const trendPoints = useMemo(() => {
    const startDate = addDays(today, -(trendRange - 1))
    return settlements
      .filter((settlement) => settlement.date >= startDate && settlement.date <= today)
      .sort((left, right) => left.date.localeCompare(right.date))
  }, [settlements, today, trendRange])
  const trendMax = Math.max(1, ...trendPoints.map((point) => Math.max(point.count, point.quota)))

  const openEntryModal = () => {
    if (isMutating || !record || record.settled) return
    setEntryTime(getCurrentTime())
    setEntryNote('')
    setActionError('')
    setEntryModalOpen(true)
  }

  const addEntry = async () => {
    if (isMutating || !record || record.settled) return
    setIsMutating(true)
    setActionError('')
    try {
      await saveRecord({
        ...record,
        count: record.count + 1,
        entries: [...record.entries, {
          time: entryTime,
          ...(entryNote.trim() ? { note: entryNote.trim() } : {}),
        }],
      })
      setEntryModalOpen(false)
      setEntryNote('')
    } catch (cause) {
      setActionError(cause instanceof Error ? `记录失败：${cause.message}` : '记录失败，请稍后重试')
    } finally {
      setIsMutating(false)
    }
  }

  const undoEntry = async () => {
    if (isMutating || !record || record.settled || record.entries.length === 0) return
    setIsMutating(true)
    setActionError('')
    try {
      await saveRecord({
        ...record,
        count: record.count - 1,
        entries: record.entries.slice(0, -1),
      })
    } catch (cause) {
      setActionError(cause instanceof Error ? `撤销失败：${cause.message}` : '撤销失败，请稍后重试')
    } finally {
      setIsMutating(false)
    }
  }

  const settleDate = async (date: string) => {
    if (isMutating) return
    setIsMutating(true)
    setActionError('')
    try {
      const result = await commitDate(date)
      if (result.status === 'committed') {
        setMessage(`${date} 已结算${result.advice ? `，${result.advice}` : '。'}`)
        setUnsettledRecords((current) => current.filter((record) => record.date !== date))
      } else if (result.status === 'already-settled') {
        setMessage(`${date} 已结算。`)
        setUnsettledRecords((current) => current.filter((record) => record.date !== date))
      } else {
        setMessage(result.reason)
      }
    } catch (cause) {
      setActionError(cause instanceof Error ? `结算失败：${cause.message}` : '结算失败，请稍后重试')
    } finally {
      setIsMutating(false)
    }
  }

  const settle = async () => {
    if (isMutating) return
    setIsMutating(true)
    setActionError('')
    try {
      const result = await commitToday()
      if (result.status === 'committed') setMessage(result.advice ?? '今天已结算，记录已锁定。')
      else if (result.status === 'already-settled') setMessage('今天已经结算过了。')
      else setMessage(result.reason)
    } catch (cause) {
      setActionError(cause instanceof Error ? `结算失败：${cause.message}` : '结算失败，请稍后重试')
    } finally {
      setIsMutating(false)
    }
  }

  const reopen = async () => {
    if (isMutating) return
    setIsMutating(true)
    setActionError('')
    try {
      const result = await reopenToday()
      setMessage(result.status === 'reopened' ? '今天已重新打开，可以继续修改。' : result.reason ?? '重新打开失败')
    } catch (cause) {
      setActionError(cause instanceof Error ? `重新打开失败：${cause.message}` : '重新打开失败，请稍后重试')
    } finally {
      setIsMutating(false)
    }
  }

  if (status === 'loading') return <section className="status-view"><p>正在加载今日记录</p></section>
  if (status === 'error') {
    return (
      <section className="status-view error-view">
        <h1>本地数据暂时打不开</h1>
        <p>{error ?? '请稍后重试'}</p>
        <button className="button secondary" type="button" onClick={() => void refresh()}>重新加载</button>
      </section>
    )
  }
  if (!state?.initialized) {
    return <section className="status-view"><h1>先建立计划</h1><p>完成设置后，才能开始记录今天。</p><Link className="button primary" to="/profile">去设置</Link></section>
  }
  if (!quotaForToday.phaseId && state.settings && today < state.settings.quitStartDate) {
    return (
      <section className="status-view">
        <h1>计划还没开始</h1>
        <p>你的计划将从 {state.settings.quitStartDate} 开始。</p>
        <Link className="button secondary" to="/profile">查看计划设置</Link>
      </section>
    )
  }

  return (
    <>
      <section className="page-intro">
        <p className="eyebrow">今日记录 · {today}</p>
        <h1>记录，不是评判</h1>
        <p>如实记下每一支，计划会根据真实节奏陪你调整。</p>
      </section>
      <section className="record-panel">
        <div className="record-count">
          <span className="section-label">今天已记录</span>
          <strong>{record?.count ?? 0}<small> 支</small></strong>
          <span className="muted-text">配额 {quota} 支</span>
        </div>
        <div className="record-actions">
          <button className="button primary large" disabled={isMutating || !record || record.settled} onClick={openEntryModal} type="button">{isMutating ? '处理中…' : '记一支烟'}</button>
          <button className="button quiet" disabled={isMutating || !record || record.settled || record.entries.length === 0} onClick={() => void undoEntry()} type="button">撤销最后一支</button>
        </div>
      </section>
      {entryModalOpen ? (
        <div className="modal-backdrop">
          <section className="entry-modal" role="dialog" aria-modal="true" aria-labelledby="entry-modal-title">
            <div className="section-heading">
              <h2 id="entry-modal-title">记录一支烟</h2>
              <span>可补记时间</span>
            </div>
            <form className="entry-form" onSubmit={(event) => {
              event.preventDefault()
              void addEntry()
            }}>
              <label className="modal-field">
                <span>吸烟时间</span>
                <input
                  required
                  aria-label="吸烟时间"
                  type="time"
                  value={entryTime}
                  onChange={(event) => setEntryTime(event.target.value)}
                />
              </label>
              <label className="modal-field">
                <span>备注（可选）</span>
                <input
                  aria-label="备注（可选）"
                  placeholder="例如：饭后、压力、社交"
                  value={entryNote}
                  onChange={(event) => setEntryNote(event.target.value)}
                />
              </label>
              {actionError ? <p className="form-message error-message" role="status">{actionError}</p> : null}
              <div className="entry-modal-actions">
                <button className="button quiet" disabled={isMutating} onClick={() => setEntryModalOpen(false)} type="button">取消</button>
                <button className="button primary" disabled={isMutating} type="submit">{isMutating ? '保存中…' : '保存这支烟'}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
      <section className="timeline">
        <div className="section-heading">
          <h2>今天的明细</h2>
          <span>{record?.settled ? '已锁定' : '未结算'}</span>
        </div>
        {record?.entries.length ? (
          <ol className="timeline-list">
            {record.entries.map((entry, index) => (
              <li key={`${entry.time}-${index}`}><span>{entry.time}</span><span>{entry.note || '未添加备注'}</span></li>
            ))}
          </ol>
        ) : <p className="muted-text">还没有记录，按下上面的按钮开始。</p>}
        <div className="settlement-actions">
          {record?.settled ? (
            <button className="button secondary" disabled={isMutating} type="button" onClick={() => void reopen()}>重新打开今日结算</button>
          ) : (
            <button className="button primary full-width" disabled={isMutating || hasUnsettledHistory} type="button" onClick={() => void settle()}>
              {isMutating ? '处理中…' : hasUnsettledHistory ? '请先结算历史记录' : '结算今天'}
            </button>
          )}
          {message ? <p className="form-message" role="status">{message}</p> : null}
          {actionError && !entryModalOpen ? <p className="form-message error-message" role="status">{actionError}</p> : null}
        </div>
      </section>
      {unsettledStatus === 'ready' && unsettledRecords.length > 0 ? (
        <section className="historical-settlements" aria-labelledby="historical-settlements-title">
          <div className="section-heading">
            <h2 id="historical-settlements-title">还有未结算记录</h2>
            <span>可补结算</span>
          </div>
          <p className="muted-text">请按日期顺序结算，历史统计才会保持准确。</p>
          <ol className="pending-settlement-list">
            {unsettledRecords.map((item, index) => (
              <li key={item.date}>
                <div>
                  <strong>{item.date}</strong>
                  <span>{item.count} 支</span>
                </div>
                <button
                  className="button secondary"
                  disabled={isMutating || index > 0}
                  type="button"
                  onClick={() => void settleDate(item.date)}
                >
                  {index === 0 ? `结算 ${item.date}` : `请先结算 ${unsettledRecords[index - 1].date}`}
                </button>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <section className="trend-panel" aria-labelledby="record-trend-title">
        <div className="section-heading">
          <h2 id="record-trend-title">记录趋势</h2>
          <div className="trend-range" role="group" aria-label="趋势范围">
            <button
              className="trend-range-button"
              type="button"
              aria-pressed={trendRange === 7}
              onClick={() => setTrendRange(7)}
            >
              近 7 天
            </button>
            <button
              className="trend-range-button"
              type="button"
              aria-pressed={trendRange === 30}
              onClick={() => setTrendRange(30)}
            >
              近 30 天
            </button>
          </div>
        </div>
        {trendStatus === 'loading' ? (
          <p className="muted-text">正在加载趋势</p>
        ) : trendStatus === 'error' ? (
          <p className="form-message error-message" role="status">趋势暂时无法加载，请重新打开记录页。</p>
        ) : trendPoints.length === 0 ? (
          <p className="muted-text">完成第一个结算日后，这里会显示你的记录趋势。</p>
        ) : (
          <>
            <div className="trend-legend" aria-hidden="true">
              <span><i className="trend-swatch actual" />实际记录</span>
              <span><i className="trend-swatch quota" />当日配额</span>
            </div>
            <div className="trend-chart" role="img" aria-label={`近${trendRange}天记录趋势`}>
              {trendPoints.map((point) => (
                <div className="trend-column" key={point.date}>
                  <div className="trend-bars">
                    <span
                      className="trend-bar actual"
                      style={{ height: `${Math.max(4, (point.count / trendMax) * 100)}%` }}
                      title={`${point.date} 实际 ${point.count} 支`}
                    />
                    <span
                      className="trend-bar quota"
                      style={{ height: `${Math.max(4, (point.quota / trendMax) * 100)}%` }}
                      title={`${point.date} 配额 ${point.quota} 支`}
                    />
                  </div>
                  <span className="trend-date">{point.date}</span>
                  <span className="trend-value">{point.count}/{point.quota} 支</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  )
}
