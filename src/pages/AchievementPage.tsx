import { StatCard } from '../components/StatCard'
import { useAppState } from '../hooks/useAppState'
import { BADGE_DEFINITIONS } from '../utils/achievement'

export function AchievementPage() {
  const { state, status } = useAppState()
  if (status === 'loading') return <section className="status-view"><p>正在加载成就</p></section>
  const achievement = state?.achievement
  const badges = achievement?.badges.map((id) => ({
    id,
    ...BADGE_DEFINITIONS[id] ?? { name: id, icon: '★' },
  })) ?? []
  return (
    <>
      <section className="page-intro">
        <p className="eyebrow">你的轨迹</p>
        <h1>每一次坚持都有记录</h1>
        <p>这里的数字都来自你已经确认的结算日。</p>
      </section>
      <div className="stats-grid">
        <StatCard label="连续记录" value={`${achievement?.recordStreak ?? 0} 天`} tone="purple" detail="连续有记录的天数" />
        <StatCard label="连续达标" value={`${achievement?.quotaStreak ?? 0} 天`} tone="blue" detail="按结算日计算" />
        <StatCard label="连续无烟" value={`${achievement?.smokeFreeStreak ?? 0} 天`} tone="green" detail="连续 0 支烟" />
        <StatCard label="最长记录" value={`${achievement?.longestRecordStreak ?? 0} 天`} tone="purple" />
        <StatCard label="最长达标" value={`${achievement?.longestQuotaStreak ?? 0} 天`} tone="green" />
        <StatCard label="最长无烟" value={`${achievement?.longestSmokeFreeStreak ?? 0} 天`} tone="blue" />
        <StatCard label="累计省下" value={`¥${(achievement?.totalMoneySaved ?? 0).toFixed(2)}`} tone="orange" />
      </div>
      <section className="simple-panel">
        <div className="section-heading"><h2>历史徽章</h2><span>{achievement?.badges.length ?? 0} 枚</span></div>
        {badges.length ? (
          <>
            <p>你已经获得 {badges.length} 枚徽章，复吸也不会抹去它们。</p>
            <ul className="badge-list">
              {badges.map((badge) => (
                <li className="badge-item" key={badge.id}>
                  <span className="badge-icon" aria-hidden="true">{badge.icon}</span>
                  <strong>{badge.name}</strong>
                  <span className="muted-text">已获得</span>
                </li>
              ))}
            </ul>
          </>
        ) : <p className="muted-text">完成第一个结算日，第一枚徽章就会出现。</p>}
      </section>
    </>
  )
}
