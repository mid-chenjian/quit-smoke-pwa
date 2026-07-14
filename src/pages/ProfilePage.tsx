import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAppState } from '../hooks/useAppState'
import { getLocalDate } from '../utils/date'

export function ProfilePage() {
  const { state, status, saveSettings, exportBackup, importBackup } = useAppState()
  const [baselineCigarettes, setBaselineCigarettes] = useState('15')
  const [cigarettePrice, setCigarettePrice] = useState('2')
  const [reductionInterval, setReductionInterval] = useState('3')
  const [quitStartDate, setQuitStartDate] = useState(getLocalDate())
  const [message, setMessage] = useState('')
  const [backupMessage, setBackupMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!state?.settings) return
    setBaselineCigarettes(String(state.settings.baselineCigarettes))
    setCigarettePrice(String(state.settings.cigarettePrice))
    setReductionInterval(String(state.settings.reductionInterval))
    setQuitStartDate(state.settings.quitStartDate)
  }, [state?.settings])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const result = await saveSettings({
        baselineCigarettes: Number(baselineCigarettes),
        cigarettePrice: Number(cigarettePrice),
        reductionInterval: Number(reductionInterval),
        quitStartDate,
      })
      setMessage(result.status === 'updated' ? '计划已保存' : result.reason)
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '保存失败，请稍后重试')
    } finally {
      setSaving(false)
    }
  }

  const downloadBackup = async () => {
    setBackupMessage('')
    try {
      const backup = await exportBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `quit-smoke-backup-${getLocalDate()}.json`
      anchor.click()
      URL.revokeObjectURL(url)
      setBackupMessage('备份已生成')
    } catch (cause) {
      setBackupMessage(cause instanceof Error ? cause.message : '导出失败，请稍后重试')
    }
  }

  const readBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBackupMessage('')
    try {
      const parsed = JSON.parse(await file.text())
      if (!window.confirm('导入会覆盖这台设备上的戒烟数据，确定继续吗？')) return
      await importBackup(parsed)
      setBackupMessage('备份已导入')
    } catch (cause) {
      setBackupMessage(cause instanceof Error ? cause.message : '导入失败，原数据未改变')
    }
  }

  if (status === 'loading') return <section className="status-view"><p>正在加载设置</p></section>

  return (
    <>
      <section className="page-intro">
        <p className="eyebrow">我的计划</p>
        <h1>{state?.initialized ? '调整你的节奏' : '先建立你的计划'}</h1>
        <p>设置只保存在本机。已完成的结算会保留历史快照，不会被新设置改写。</p>
      </section>

      <form className="settings-form" onSubmit={submit}>
        <label>
          <span>日常基线烟量</span>
          <span className="field-hint">支 / 天</span>
          <input min="1" max="100" required type="number" value={baselineCigarettes} onChange={(event) => setBaselineCigarettes(event.target.value)} />
        </label>
        <label>
          <span>每支烟价格</span>
          <span className="field-hint">元</span>
          <input min="0.01" max="1000" step="0.01" required type="number" value={cigarettePrice} onChange={(event) => setCigarettePrice(event.target.value)} />
        </label>
        <label>
          <span>每隔几天减 1 支</span>
          <span className="field-hint">1 - 30 天</span>
          <input min="1" max="30" required type="number" value={reductionInterval} onChange={(event) => setReductionInterval(event.target.value)} />
        </label>
        <label>
          <span>计划开始日期</span>
          <span className="field-hint">本地日期</span>
          <input required type="date" value={quitStartDate} onChange={(event) => setQuitStartDate(event.target.value)} />
        </label>
        <button className="button primary full-width" disabled={saving} type="submit">
          {saving ? '保存中…' : '保存计划'}
        </button>
        {message ? <p className="form-message" role="status">{message}</p> : null}
      </form>

      <section className="backup-panel">
        <div>
          <p className="section-label">数据备份</p>
          <h2>把记录带走，也留在本机</h2>
          <p>导出完整 JSON 备份。导入前会先校验，失败不会清空现有数据。</p>
        </div>
        <div className="backup-actions">
          <button className="button secondary" type="button" onClick={() => void downloadBackup()}>导出数据</button>
          <button className="button quiet" type="button" onClick={() => fileInputRef.current?.click()}>导入数据</button>
          <input
            ref={fileInputRef}
            className="visually-hidden"
            accept="application/json,.json"
            aria-label="选择备份文件"
            type="file"
            onChange={(event) => void readBackup(event)}
          />
        </div>
        {backupMessage ? <p className="form-message" role="status">{backupMessage}</p> : null}
      </section>
    </>
  )
}
