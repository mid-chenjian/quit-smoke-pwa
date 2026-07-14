import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { StatCard } from '../components/StatCard'
import { useAppState } from '../hooks/useAppState'
import { getQuotaForDate } from '../utils/plan'
import { getLocalDate } from '../utils/date'

export function HomePage() {
  const { status, error, state, refresh } = useAppState()

  if (status === 'loading') {
    return <section className="status-view"><p>正在加载你的戒烟计划</p></section>
  }

  if (status === 'error' || !state) {
    return (
      <section className="status-view error-view">
        <h1>本地数据暂时打不开</h1>
        <p>{error ?? '请稍后重试'}</p>
        <button className="button secondary" type="button" onClick={() => void refresh()}>重新加载</button>
      </section>
    )
  }

  if (!state.initialized || !state.settings) {
    return (
      <>
        <section className="page-intro">
          <p className="eyebrow">今天也算数</p>
          <h1>从一个轻一点的决定开始</h1>
          <p>先告诉我你的日常烟量和减量节奏，我会把计划留在这台设备里。</p>
        </section>
        <EmptyState
          icon="◎"
          title="先设置你的减量计划"
          description="设置完成后，这里会显示今天的配额、剩余数量和真实进度。"
          action={<Link className="button primary" to="/profile">去设置</Link>}
        />
      </>
    )
  }

  const today = getLocalDate()
  const { quota } = getQuotaForDate(state.planState.phases, today)
  const count = state.todayRecord?.count ?? 0
  const remaining = Math.max(0, quota - count)
  const hasSettlements = state.achievement.lastSettledDate !== ''
  const progress = quota === 0 ? 100 : (count / quota) * 100

  return (
    <>
      <section className="page-intro home-intro">
        <div>
          <p className="eyebrow">今天 · {today.slice(5).replace('-', '月')}日</p>
          <h1>一步一步，慢慢轻下来</h1>
          <p>{hasSettlements ? '按自己的节奏继续，今天也只需要做好今天。' : '这是你的第一个记录日，从现在开始就好。'}</p>
        </div>
        <div className="sun-mark" aria-hidden="true">☼</div>
      </section>

      <section className="quota-panel">
        <div className="quota-copy">
          <p className="section-label">今日剩余配额</p>
          <p className="quota-number">{remaining}<span>支</span></p>
          <p className="muted-text"><span>今日配额</span> <span>{quota} 支</span> · 已记录 {count} 支</p>
        </div>
        <div className="quota-ring" style={{ '--progress': `${Math.min(100, progress)}%` } as CSSProperties}>
          <span>{quota === 0 ? '无烟' : `${Math.round(Math.min(100, progress))}%`}</span>
        </div>
      </section>

      <div className="action-row">
        <Link className="button primary" to="/record">开始记录</Link>
        <Link className="button quiet" to="/coping">烟瘾来了</Link>
      </div>

      <section className="stats-grid" aria-label="戒烟统计">
        <StatCard
          label="连续达标"
          value={hasSettlements ? `${state.achievement.quotaStreak} 天` : '尚未开始'}
          tone="blue"
          detail="按结算日计算"
        />
        <StatCard
          label="连续无烟"
          value={hasSettlements ? `${state.achievement.smokeFreeStreak} 天` : '尚未开始'}
          tone="green"
          detail="从真实记录计算"
        />
        <StatCard
          label="累计省下"
          value={hasSettlements ? `¥${state.achievement.totalMoneySaved.toFixed(2)}` : '尚未开始'}
          tone="orange"
          detail="按历史快照计算"
        />
      </section>

      {!hasSettlements ? (
        <EmptyState
          icon="□"
          title="还没有结算记录"
          description="今天记录结束后，点击结算，连续天数和省钱统计才会开始累计。"
          action={<Link className="text-link" to="/record">去记录今天</Link>}
        />
      ) : (
        <section className="insight-band">
          <div className="insight-icon" aria-hidden="true">↗</div>
          <div>
            <p className="section-label">今日提示</p>
            <p>少一支，就是给身体多一点空间。</p>
          </div>
        </section>
      )}
    </>
  )
}
