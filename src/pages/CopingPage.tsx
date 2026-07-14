import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppState } from '../hooks/useAppState'
import { getLocalDate } from '../utils/date'

const breathingPhases = [
  { label: '吸气', duration: 2 },
  { label: '屏气', duration: 3 },
  { label: '呼气', duration: 4 },
]

type BreathingStatus = 'idle' | 'running' | 'paused' | 'complete'

type BreathingState = {
  status: BreathingStatus
  phaseIndex: number
  secondsRemaining: number
}

type BreathingAction = { type: 'start' } | { type: 'pause' } | { type: 'tick' }

const initialBreathingState: BreathingState = {
  status: 'idle',
  phaseIndex: 0,
  secondsRemaining: breathingPhases[0].duration,
}

function breathingReducer(state: BreathingState, action: BreathingAction): BreathingState {
  if (action.type === 'start') {
    if (state.status === 'complete') {
      return { ...initialBreathingState, status: 'running' }
    }
    return { ...state, status: 'running' }
  }

  if (action.type === 'pause') {
    return state.status === 'running' ? { ...state, status: 'paused' } : state
  }

  if (state.status !== 'running') return state
  if (state.secondsRemaining > 1) {
    return { ...state, secondsRemaining: state.secondsRemaining - 1 }
  }

  if (state.phaseIndex === breathingPhases.length - 1) {
    return { ...state, status: 'complete', secondsRemaining: 0 }
  }

  const phaseIndex = state.phaseIndex + 1
  return {
    ...state,
    phaseIndex,
    secondsRemaining: breathingPhases[phaseIndex].duration,
  }
}

export function CopingPage() {
  const { saveCraving } = useAppState()
  const [breathing, dispatchBreathing] = useReducer(breathingReducer, initialBreathingState)
  const [intensity, setIntensity] = useState(5)
  const [copingMethod, setCopingMethod] = useState('深呼吸')
  const [resolved, setResolved] = useState(false)
  const [message, setMessage] = useState('')

  const running = breathing.status === 'running'
  const currentPhase = breathingPhases[breathing.phaseIndex]

  useEffect(() => {
    if (!running) return undefined

    const interval = window.setInterval(() => {
      dispatchBreathing({ type: 'tick' })
    }, 1_000)

    return () => window.clearInterval(interval)
  }, [running])

  const toggle = () => {
    dispatchBreathing({ type: running ? 'pause' : 'start' })
  }

  const save = async () => {
    const now = new Date()
    await saveCraving({
      id: crypto.randomUUID(),
      date: getLocalDate(),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      intensity,
      copingMethod,
      resolved,
    })
    setMessage('已保存这次烟瘾记录')
  }

  return (
    <>
      <section className="page-intro">
        <p className="eyebrow">烟瘾应对</p>
        <h1>先陪自己过这一分钟</h1>
        <p>冲动会过去。把注意力交给呼吸，给自己一点缓冲。</p>
      </section>
      <section className={`breathing-panel ${running ? 'running' : ''}`}>
        <div className="breathing-orbit"><span>{running ? currentPhase.label : breathing.status === 'complete' ? '完成' : '准备'}</span></div>
        <p className="breathing-count">{running ? `${breathing.secondsRemaining} 秒` : breathing.status === 'complete' ? '本轮结束' : '2 · 3 · 4'}</p>
        <p className="muted-text">吸气 2 秒 · 屏气 3 秒 · 呼气 4 秒</p>
        <button className="button primary" type="button" onClick={toggle}>{running ? '暂停练习' : breathing.status === 'complete' ? '再来一次' : '开始练习'}</button>
      </section>
      <section className="coping-log">
        <div className="section-heading">
          <h2>记下这次烟瘾</h2>
          <span>只保存在本机</span>
        </div>
        <label className="range-field">
          <span>烟瘾强度</span>
          <output>{intensity}/10</output>
          <input
            aria-label="烟瘾强度"
            type="range"
            min="1"
            max="10"
            value={intensity}
            onChange={(event) => setIntensity(Number(event.target.value))}
          />
        </label>
        <label className="select-field">
          <span>应对方式</span>
          <select value={copingMethod} onChange={(event) => setCopingMethod(event.target.value)}>
            <option>深呼吸</option>
            <option>散步</option>
            <option>喝水</option>
            <option>转移注意力</option>
          </select>
        </label>
        <label className="check-field">
          <input type="checkbox" checked={resolved} onChange={(event) => setResolved(event.target.checked)} />
          <span>我已经挺过去了</span>
        </label>
        <button className="button secondary full-width" type="button" onClick={() => void save()}>保存这次应对</button>
        {message ? <p className="form-message" role="status">{message}</p> : null}
      </section>
      <Link className="text-link back-link" to="/">回到首页</Link>
    </>
  )
}
