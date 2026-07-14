import { useAppState } from '../hooks/useAppState'
import { healthMilestones } from '../data/healthMilestones'
import { hoursSince } from '../utils/date'

export function HealthPage() {
  const { state, status } = useAppState()
  if (status === 'loading') return <section className="status-view"><p>正在加载健康进度</p></section>
  const quitStartedAt = state?.achievement.quitStartedAt
  const hours = quitStartedAt ? hoursSince(quitStartedAt) : 0
  const elapsedHours = Math.max(0, hours)
  const nextMilestone = quitStartedAt
    ? healthMilestones.find((milestone) => elapsedHours < milestone.thresholdHours)?.id
    : undefined
  return (
    <>
      <section className="page-intro">
        <p className="eyebrow">身体的回信</p>
        <h1>{quitStartedAt ? '你已经开始恢复' : '减量也是进展'}</h1>
        <p>{quitStartedAt ? `已从你的${state?.achievement.quitStartedAtEstimated ? '估算' : '实际'}起点经过约 ${Math.max(0, Math.floor(hours))} 小时。` : '完成戒烟后，里程碑会按时间推进。'}</p>
      </section>
      <section className="simple-panel health-note">
        <span className="health-symbol" aria-hidden="true">♥</span>
        <div>
          <h2>{quitStartedAt ? '健康时间线正在进行' : '先把今天过好'}</h2>
          <p>健康信息为一般性资料，不代表个人效果，也不替代个人医疗建议。</p>
        </div>
      </section>
      <section className="health-timeline" aria-labelledby="health-milestones-title">
        <div className="section-heading">
          <h2 id="health-milestones-title">健康里程碑</h2>
          <span>公开资料整理</span>
        </div>
        <p className="health-disclaimer">
          {quitStartedAt
            ? '每个人的恢复过程不同；如有不适，请咨询专业医务人员。'
            : '当前处于减量阶段；完成戒烟后，里程碑会从实际起点按时间推进。每个人的恢复过程不同，如有不适请咨询专业医务人员。'}
        </p>
        <ol className="health-milestone-list">
          {healthMilestones.map((milestone) => {
            const achieved = Boolean(quitStartedAt) && elapsedHours >= milestone.thresholdHours
            const milestoneStatus = !quitStartedAt
              ? 'upcoming'
              : achieved
                ? 'achieved'
                : milestone.id === nextMilestone
                  ? 'current'
                  : 'upcoming'
            return (
              <li className={`health-milestone ${milestoneStatus}`} key={milestone.id}>
                <span className="health-milestone-marker" aria-hidden="true" />
                <div className="health-milestone-content">
                  <div className="health-milestone-meta">
                    <span>{milestone.timing}</span>
                    <span>{!quitStartedAt ? '戒烟后开始' : achieved ? '已达成' : milestoneStatus === 'current' ? '当前阶段' : '之后'}</span>
                  </div>
                  <h3>{milestone.title}</h3>
                  <p>{milestone.description}</p>
                  <span className="health-source">
                    来源：{milestone.sourceLabel}
                    {' · '}
                    <a href={milestone.sourceUrl} target="_blank" rel="noreferrer">查看来源</a>
                  </span>
                </div>
              </li>
            )
          })}
        </ol>
      </section>
    </>
  )
}
